import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { asc, count, eq, lte, sql } from 'drizzle-orm'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import { notificationKindIsOn } from '#/database/request-scope/module-switches'
import type { NotificationChannel } from '#/database/schema/domain-enums'
import { EmailService, NotificationEmail } from '#/email'
import { transactionsTable, usersTable } from '#/database/schema'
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
import {
  type InboxSource,
  NoticeExtensions,
  type ReminderMessage,
} from './notification-hooks'
import { isReminderTime, ownerIsAdmin, remind } from './reminder-run'
import { noticeEmail } from './notification-email'
import { assertSafeMessage } from './notification-text'
import { unsubscribeUrl } from './unsubscribe'
import {
  notificationPreferencesTable,
  notificationQueueTable,
  notificationSettingsTable,
  type NotificationQueueRow,
} from './notifications.schema'
import { PushService } from './push.service'
import type { PushOutcome, PushPayload } from './web-push.service'

/**
 * What `notify` did; `late`: a reminder the quiet hours would have pushed
 * to another day, dropped.
 */
export type NotifyResult = 'off' | 'queued' | 'sent' | 'late'

/** What sends a notification to the owner's phones and browsers. */
export interface PhonePush {
  sendToAll(kind: string, payload: PushPayload): Promise<PushOutcome[]>
}

/** The digest's notification when it groups several. */
export const DIGEST_TITLE = 'Résumé du jour'
const DIGEST_URL = '/dashboard'

/**
 * The one way out for every notification (#721), as the current owner:
 * reads the user's choice for the kind (on or off, channel), their quiet
 * hours and daily digest, queues the notification until it may go, and
 * sends what is due on the phone (the installed app, Web Push) and / or
 * by email. The text is checked
 * (`notification-text.ts`, and again by the database) so it never shows an
 * amount, a balance, a bank label or an account number. Only the email about
 * shared expenses adds their amounts, read when it goes (`noticeEmail`).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name)
  private readonly reminders = new Map<string, ReminderMessage>()
  private readonly inboxes: InboxSource[] = []
  /** What the domains built on notifications add to its notices (#1150). */
  readonly notices = new NoticeExtensions()
  private readonly kinds: Readonly<Record<string, NotificationKindDefinition>>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(PushService) private readonly push: PhonePush,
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
    // Never a kind of a module the owner switched off (#982).
    if (!(await notificationKindIsOn(this.database.db, kind))) return 'off'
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
      claimIds: message.claimIds ?? null,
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
   * (`registerReminder`) is skipped. Each goes in a savepoint of its own:
   * one that fails is tried again at the next run, the others go (#1368).
   * An admin account (#704) has nothing to be reminded of.
   */
  async runReminders(now: Date = new Date()): Promise<number> {
    if (await ownerIsAdmin(this.database.db)) return 0
    const clock = parisClock(now)
    const { digestMinute } = await this.preferences()
    let queued = 0
    for (const [kind, definition] of Object.entries(this.kinds)) {
      const write = this.reminders.get(kind)
      if (!write || (!definition.reminder && !definition.atDigest)) continue
      const setting = await this.setting(kind, definition)
      if (!setting.enabled || setting.lastRemindedOn === clock.date) continue
      const due = definition.reminder
        ? isReminderTime(setting, clock)
        : clock.minute >= digestMinute
      if (!due) continue
      try {
        const went = await this.database.db.transaction(() =>
          remind(
            this.database.db,
            { kind, definition, setting, write },
            {
              now,
              notify: this.notify.bind(this),
            },
          ),
        )
        if (went) queued++
      } catch (error) {
        this.logger.warn(`Reminder ${kind} failed (${(error as Error).name})`)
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
          ...noticeEmail(kind, message, await this.claims(message)),
          openUrl: new URL(message.url, env.APP_URL).toString(),
          ...(stoppable
            ? { unsubscribeUrl: unsubscribeUrl(user.id, kind) }
            : {}),
          ...(this.kinds[kind]?.family === 'friends' && env.TESTFLIGHT_URL
            ? { installUrl: env.TESTFLIGHT_URL }
            : {}),
        }),
      })
    } catch {
      // EmailService has logged the SMTP error class; the push still went.
      this.logger.warn(`email ${kind}: not sent`)
    }
  }

  /**
   * The shared expenses of a message as they are now, for its email alone:
   * the queue and the phone only ever hold their ids, titles and days.
   */
  private async claims({ claimIds }: NotificationMessage) {
    const read = this.notices.claimsReader()
    return claimIds && read ? read(this.database.db, claimIds) : []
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

/** A queued row as the message it carries. */
function asMessage(row: NotificationQueueRow): NotificationMessage {
  return {
    title: row.title,
    ...(row.body ? { body: row.body } : {}),
    url: row.url,
    ...(row.claimIds ? { claimIds: row.claimIds } : {}),
  }
}

/** The digest of several notifications: one title, their titles listed. */
function digestMessage(
  rows: Pick<NotificationQueueRow, 'title'>[],
): NotificationMessage {
  const body = rows.map((row) => row.title).join('\n')
  return {
    title: DIGEST_TITLE,
    body: body.length <= 160 ? body : `${body.slice(0, 159)}…`,
    url: DIGEST_URL,
  }
}
