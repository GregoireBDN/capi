import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { asc, count, eq, lte, sql } from 'drizzle-orm'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import type { NotificationChannel } from '#/database/schema/domain-enums'
import { EmailService } from '#/email/email.service'
import { NotificationEmail } from '#/email/templates/notification'
import { transactionsTable } from '#/transactions/transactions.schema'
import { usersTable } from '#/user/user.schema'
import {
  DEFAULT_PREFERENCES,
  type DeliveryPreferences,
  deliveryTime,
  parisClock,
} from './notification-clock'
import {
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_KINDS,
  isLockedKind,
  type NotificationKindDefinition,
  type NotificationMessage,
} from './notification-kinds'
import { isAppPath, isSafeNotificationText } from './notification-text'
import { unsubscribeUrl } from './unsubscribe'
import {
  notificationPreferencesTable,
  notificationQueueTable,
  notificationSettingsTable,
  type NotificationQueueRow,
} from './notifications.schema'
import { type PushPayload, WebPushService } from './web-push.service'

/**
 * What `notify` did; `late`: a reminder the quiet hours would have pushed
 * to another day, dropped.
 */
export type NotifyResult = 'off' | 'queued' | 'sent' | 'late'

/** What a reminder's message is written from. */
export interface ReminderContext {
  /** Today, Europe/Paris, `YYYY-MM-DD`. */
  today: string
  now: Date
  /** « Seulement si je n'ai rien noté » (#723), null if the kind has none. */
  onlyIfNothingNoted: boolean | null
  /** « Relevé à importer »'s delay in days (#724), null if none. */
  staleAfterDays: number | null
  /** « Opérations à revoir »'s threshold (#724), null if none. */
  minCount: number | null
  /** What the last reminder of the kind was about (#724); null = none. */
  lastOccurrence: string | null
}

/**
 * A reminder's answer: a message (or null, nothing today), or with the
 * occurrence it is about (#724), remembered once sent (or at once when
 * `message` is null), so that the same one never goes twice.
 */
export type ReminderOutcome =
  | NotificationMessage
  | null
  | { occurrence: string; message: NotificationMessage | null }

/** Writes a reminder's message when its time comes. */
export type ReminderMessage = (
  context: ReminderContext,
) => Promise<ReminderOutcome>

/**
 * Tells the current owner what another user asked of them (#580): reads the
 * shared rows addressed to them, notifies, and marks them told, in their own
 * session. Run by `NotificationsJob` for each user, before the reminders.
 */
export type InboxSource = (now: Date) => Promise<void>

/** The digest's notification when it groups several. */
export const DIGEST_TITLE = 'Résumé du jour'
const DIGEST_URL = '/dashboard'

/**
 * The one way out for every notification (#721), as the current owner:
 * reads the user's choice for the kind (on or off, channel), their quiet
 * hours and daily digest, queues the notification until it may go, and
 * sends what is due by Web Push and / or email. The text is checked
 * (`notification-text.ts`, and again by the database) so it never shows an
 * amount, a balance, a bank label or an account number.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name)
  private readonly reminders = new Map<string, ReminderMessage>()
  private readonly inboxes: InboxSource[] = []
  private readonly kinds: Readonly<Record<string, NotificationKindDefinition>>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(WebPushService) private readonly push: WebPushService,
    @Inject(EmailService) private readonly email: EmailService,
    @Optional()
    @Inject(NOTIFICATION_CATALOGUE)
    kinds?: Readonly<Record<string, NotificationKindDefinition>>,
  ) {
    this.kinds = kinds ?? NOTIFICATION_KINDS
  }

  /** Gives a reminder kind its message (called by the kind's module). */
  registerReminder(kind: string, message: ReminderMessage): void {
    const definition = this.kinds[kind]
    if (!definition?.reminder && !definition?.atDigest) {
      throw new Error(`Not a reminder kind: ${kind}`)
    }
    this.reminders.set(kind, message)
  }

  /** Adds what another user may ask of the owner (called by its module). */
  registerInbox(source: InboxSource): void {
    this.inboxes.push(source)
  }

  /** Turns what others asked of the current owner into notifications. */
  async runInboxes(now: Date = new Date()): Promise<void> {
    for (const source of this.inboxes) await source(now)
  }

  /**
   * Sends `message` as a notification of `kind` to the current owner, when
   * their settings allow: now, or queued until the quiet hours end or the
   * digest's time. A reminder of `reminderOn` (its day, Paris) went at the
   * time the user chose: it never waits for the digest, and is dropped when
   * the quiet hours would push it to another day (#723).
   */
  async notify(
    kind: string,
    message: NotificationMessage,
    now: Date = new Date(),
    { reminderOn }: { reminderOn?: string } = {},
  ): Promise<NotifyResult> {
    const definition = this.kinds[kind]
    if (!definition) throw new Error(`Unknown notification kind: ${kind}`)
    assertSafeMessage(message)
    const setting = await this.setting(kind, definition)
    if (!setting.enabled) return 'off'
    const { at, digest } = deliveryTime(
      now,
      await this.preferences(),
      !definition.urgent && reminderOn === undefined,
    )
    if (reminderOn !== undefined && parisClock(at).date !== reminderOn) {
      return 'late'
    }
    await this.database.db.insert(notificationQueueTable).values({
      kind,
      title: message.title,
      body: message.body ?? null,
      url: message.url,
      channel: setting.channel,
      digest,
      deliverAfter: at,
    })
    if (at.getTime() > now.getTime()) return 'queued'
    await this.dispatchDue(now)
    return 'sent'
  }

  /**
   * Sends the current owner's notifications that are due: each on its own,
   * and those that waited for the digest as one per channel. A row is
   * deleted before it is sent, so nothing goes twice.
   */
  async dispatchDue(now: Date = new Date()): Promise<number> {
    const due = await this.database.db
      .delete(notificationQueueTable)
      .where(lte(notificationQueueTable.deliverAfter, now))
      .returning()
    if (due.length === 0) return 0
    due.sort((a, b) => a.deliverAfter.getTime() - b.deliverAfter.getTime())
    const badge = await this.badge()
    let sent = 0
    for (const row of due.filter((row) => !row.digest)) {
      await this.send(row.kind, asMessage(row), row.channel, badge)
      sent++
    }
    const digests = due.filter((row) => row.digest)
    for (const channel of ['push', 'email', 'both'] as const) {
      const rows = digests.filter((row) => row.channel === channel)
      if (rows.length === 0) continue
      await this.send(
        rows.length === 1 ? rows[0].kind : 'digest',
        rows.length === 1 ? asMessage(rows[0]) : digestMessage(rows),
        channel,
        badge,
      )
      sent++
    }
    return sent
  }

  /**
   * Queues the reminders whose time has come today (Paris), each looked at
   * once a day, for the current owner: on its days at its time, a monthly
   * one from its day of the month on (#724), a digest one at the digest's
   * time (#724). A reminder whose message is not written yet
   * (`registerReminder`) is skipped.
   */
  async runReminders(now: Date = new Date()): Promise<number> {
    const clock = parisClock(now)
    let digestMinute: number | null = null
    let queued = 0
    for (const [kind, definition] of Object.entries(this.kinds)) {
      const write = this.reminders.get(kind)
      if (!write || (!definition.reminder && !definition.atDigest)) continue
      const setting = await this.setting(kind, definition)
      if (!setting.enabled || setting.lastRemindedOn === clock.date) continue
      if (definition.reminder) {
        if (
          setting.remindAtMinute === null ||
          setting.remindDays === null ||
          clock.minute < setting.remindAtMinute
        ) {
          continue
        }
        if (setting.remindDayOfMonth !== null) {
          if (Number(clock.date.slice(8, 10)) < setting.remindDayOfMonth) {
            continue
          }
        } else if ((setting.remindDays & (1 << clock.weekday)) === 0) {
          continue
        }
      } else {
        digestMinute ??= (await this.preferences()).digestMinute
        if (clock.minute < digestMinute) continue
      }
      await this.database.db
        .insert(notificationSettingsTable)
        .values({
          kind,
          enabled: setting.enabled,
          channel: setting.channel,
          remindAtMinute: definition.reminder ? setting.remindAtMinute : null,
          remindDays: definition.reminder ? setting.remindDays : null,
          lastRemindedOn: clock.date,
        })
        .onConflictDoUpdate({
          target: [
            notificationSettingsTable.userId,
            notificationSettingsTable.kind,
          ],
          set: { lastRemindedOn: clock.date },
        })
      const outcome = await write({
        today: clock.date,
        now,
        onlyIfNothingNoted: setting.onlyIfNothingNoted,
        staleAfterDays: setting.staleAfterDays,
        minCount: setting.minCount,
        lastOccurrence: setting.lastOccurrence,
      })
      const { message, occurrence } =
        outcome !== null && 'occurrence' in outcome
          ? outcome
          : { message: outcome, occurrence: null }
      let remember = occurrence
      // The same occurrence as last time went already.
      if (
        message &&
        (occurrence === null || occurrence !== setting.lastOccurrence)
      ) {
        // A reminder goes at its own time; a digest one waits like any other.
        const result = await this.notify(
          kind,
          message,
          now,
          definition.reminder ? { reminderOn: clock.date } : {},
        )
        if (result === 'queued' || result === 'sent') queued++
        // Not sent (quiet hours): the same occurrence may go another day.
        else remember = null
      }
      if (remember !== null && remember !== setting.lastOccurrence) {
        await this.database.db
          .update(notificationSettingsTable)
          .set({ lastOccurrence: remember })
          .where(eq(notificationSettingsTable.kind, kind))
      }
    }
    return queued
  }

  private async send(
    kind: string,
    message: NotificationMessage,
    channel: NotificationChannel,
    badge: number,
  ): Promise<void> {
    if (channel === 'push' || channel === 'both') {
      const payload: PushPayload = {
        title: message.title,
        ...(message.body ? { body: message.body } : {}),
        url: message.url,
        badge,
      }
      await this.push.sendToAll(kind, payload)
    }
    if (channel === 'email' || channel === 'both') {
      await this.sendEmail(kind, message)
    }
  }

  private async sendEmail(
    kind: string,
    message: NotificationMessage,
  ): Promise<void> {
    const [user] = await this.database.db
      .select({ id: usersTable.id, email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, sql`app_user_id()`))
    if (!user) return
    // « Ne plus recevoir » (#580): one kind, never a security one or the
    // digest (several kinds: Réglages).
    const stoppable = this.kinds[kind] !== undefined && !isLockedKind(kind)
    try {
      await this.email.sendMail('notification', user.email, {
        subject: message.title,
        element: NotificationEmail({
          title: message.title,
          lines: message.body ? message.body.split('\n') : [],
          openUrl: new URL(message.url, env.APP_URL).toString(),
          ...(stoppable
            ? { unsubscribeUrl: unsubscribeUrl(user.id, kind) }
            : {}),
        }),
      })
    } catch {
      // EmailService has logged the SMTP error class; the push still went.
      this.logger.warn(`email ${kind}: not sent`)
    }
  }

  /** The app badge: how many operations wait in « À revoir ». */
  private async badge(): Promise<number> {
    const [{ value }] = await this.database.db
      .select({ value: count() })
      .from(transactionsTable)
      .where(eq(transactionsTable.needsReview, true))
    return value
  }

  private async preferences(): Promise<DeliveryPreferences> {
    const [row] = await this.database.db
      .select()
      .from(notificationPreferencesTable)
      .limit(1)
    return row ?? DEFAULT_PREFERENCES
  }

  private async setting(kind: string, definition: NotificationKindDefinition) {
    const saved = await this.savedSetting(kind, definition)
    return {
      ...saved,
      remindDayOfMonth: definition.reminder?.defaultDayOfMonth
        ? (saved.remindDayOfMonth ?? definition.reminder.defaultDayOfMonth)
        : null,
      staleAfterDays: definition.staleAfterDays
        ? (saved.staleAfterDays ?? definition.staleAfterDays)
        : null,
      minCount: definition.minCount
        ? (saved.minCount ?? definition.minCount)
        : null,
      onlyIfNothingNoted:
        definition.onlyIfNothingNoted === undefined
          ? null
          : (saved.onlyIfNothingNoted ?? definition.onlyIfNothingNoted),
    }
  }

  private async savedSetting(
    kind: string,
    definition: NotificationKindDefinition,
  ) {
    const [row] = await this.database.db
      .select()
      .from(notificationSettingsTable)
      .where(eq(notificationSettingsTable.kind, kind))
      .limit(1)
    return (
      row ?? {
        enabled: definition.defaultEnabled,
        channel: definition.defaultChannel,
        remindAtMinute: definition.reminder?.defaultAtMinute ?? null,
        remindDays: definition.reminder?.defaultDays ?? null,
        lastRemindedOn: null,
        onlyIfNothingNoted: null,
        remindDayOfMonth: null,
        staleAfterDays: null,
        minCount: null,
        lastOccurrence: null,
        thresholdPercent: null,
        thresholdCents: null,
        delayDays: null,
      }
    )
  }

  /** The queue of the current owner, oldest first (specs, the settings). */
  pending(): Promise<NotificationQueueRow[]> {
    return this.database.db
      .select()
      .from(notificationQueueTable)
      .orderBy(asc(notificationQueueTable.deliverAfter))
  }
}

/** Refuses a text a locked screen must never show (a programming error). */
export function assertSafeMessage(message: NotificationMessage): void {
  const texts = [message.title, message.body ?? '']
  if (!texts.every(isSafeNotificationText)) {
    throw new Error('A notification never shows an amount or a number')
  }
  if (!isAppPath(message.url)) {
    throw new Error('A notification opens a page of the app')
  }
}

/** A queued row as the message it carries. */
function asMessage(row: NotificationQueueRow): NotificationMessage {
  return {
    title: row.title,
    ...(row.body ? { body: row.body } : {}),
    url: row.url,
  }
}

/** The digest of several notifications: one title, their titles listed. */
export function digestMessage(
  rows: Pick<NotificationQueueRow, 'title'>[],
): NotificationMessage {
  const body = rows.map((row) => row.title).join('\n')
  return {
    title: DIGEST_TITLE,
    body: body.length <= 160 ? body : `${body.slice(0, 159)}…`,
    url: DIGEST_URL,
  }
}
