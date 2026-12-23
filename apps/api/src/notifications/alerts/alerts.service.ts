import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { and, eq, gte, inArray, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { LOCKED_TEXT, UNREADABLE_TEXT } from '#/common/encryption/user-text'
import { parisClock } from '../notification-clock'
import {
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_KINDS,
  type NotificationKindDefinition,
  type NotificationMessage,
} from '../notification-kinds'
import { isSafeNotificationText } from '../notification-text'
import { NotificationsService } from '../notifications.service'
import {
  notificationAlertsTable,
  notificationQueueTable,
  notificationScopesTable,
  notificationSettingsTable,
} from '../notifications.schema'

/** A kind's options, as the user chose them or its defaults (#725). */
interface AlertSettings {
  thresholdPercent: number | null
  thresholdCents: number | null
  delayDays: number | null
  /** The categories or accounts chosen; empty = all. */
  scopeIds: readonly string[]
}

/** What an alert's check is given. */
export interface AlertContext {
  /** Today, Europe/Paris, `YYYY-MM-DD`. */
  today: string
  now: Date
  settings: AlertSettings
}

/**
 * One thing whose condition holds now (a category over its budget this
 * month, an envelope filled…). `subject` names it with ids and dates only
 * (`notification_alerts_subject_format`); `silent` records it without
 * telling (« presque atteint » when the budget is already over).
 */
export interface AlertItem {
  subject: string
  /** A name the text may show (a category's, an envelope's), or null. */
  name: string | null
  /** The page it opens when it is the only one. */
  url: string
  silent?: boolean
}

/**
 * A kind checked after each import or entry (#725): what holds now, and the
 * one notification for what started to hold since the last check.
 */
export interface AlertKind {
  /**
   * What holds now, or null when this run cannot tell (a job that would
   * need a text under the user's key, #1373): nothing is told nor forgotten.
   */
  check(context: AlertContext): Promise<AlertItem[] | null>
  message(items: readonly AlertItem[]): NotificationMessage
  /**
   * Its notification still waiting (quiet hours, digest) is dropped once a
   * subject ended, then written again for what it said that still holds.
   */
  withdrawOnceOver?: boolean
}

/**
 * Budget, balance and subscription alerts (#725). Capi sees the bank only
 * at import, so they are checked after each import or entry, never in real
 * time: `NotificationsJob` calls `run` every minute for each user, and the
 * checks run only when the user's data (or the day) changed since the last
 * run. Each subject goes **once** while its condition holds
 * (`notification_alerts`), and may go again once it ended (back under the
 * threshold). Texts carry a category's or an envelope's name at most, never
 * an amount (checked again by `notify`).
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name)
  private readonly alerts = new Map<string, AlertKind>()
  /** The data each user's last run saw (`stamp`), by user id. */
  private readonly seen = new Map<string, string>()
  private readonly kinds: Readonly<Record<string, NotificationKindDefinition>>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
    @Optional()
    @Inject(NOTIFICATION_CATALOGUE)
    kinds?: Readonly<Record<string, NotificationKindDefinition>>,
  ) {
    this.kinds = kinds ?? NOTIFICATION_KINDS
  }

  /** Gives a kind its check (called by the kind's module). */
  register(kind: string, alert: AlertKind): void {
    if (!this.kinds[kind]) throw new Error(`Unknown notification kind: ${kind}`)
    this.alerts.set(kind, alert)
  }

  /**
   * For the current owner: runs the checks when their data or the day
   * changed since the last run (or always with `force`), and notifies what
   * started to hold. Returns how many notifications went or were queued.
   */
  async run(
    now: Date = new Date(),
    { force = false }: { force?: boolean } = {},
  ): Promise<number> {
    if (this.alerts.size === 0) return 0
    const { user, stamp } = await this.stamp(now)
    if (user === null) return 0
    if (!force && this.seen.get(user) === stamp) return 0
    const told = await this.check(now)
    this.seen.set(user, stamp)
    return told
  }

  /** Runs every registered check once, as the current owner. */
  async check(now: Date = new Date()): Promise<number> {
    const today = parisClock(now).date
    const settings = await this.settings()
    let told = 0
    for (const [kind, alert] of this.alerts) {
      const definition = this.kinds[kind]
      const saved = settings.get(kind)
      if (!(saved?.enabled ?? definition.defaultEnabled)) continue
      const context: AlertContext = {
        today,
        now,
        settings: {
          thresholdPercent:
            definition.thresholdPercent === undefined
              ? null
              : (saved?.thresholdPercent ?? definition.thresholdPercent),
          thresholdCents:
            definition.thresholdCents === undefined
              ? null
              : (saved?.thresholdCents ?? definition.thresholdCents),
          delayDays:
            definition.delayDays === undefined
              ? null
              : (saved?.delayDays ?? definition.delayDays),
          scopeIds: saved?.scopeIds ?? [],
        },
      }
      try {
        // Its own savepoint: a check that fails leaves the others running.
        const went = await this.database.db.transaction(async () => {
          const items = await alert.check(context)
          return items !== null && this.remember(kind, items, now, alert)
        })
        if (went) told++
      } catch (error) {
        this.logger.warn(`alert ${kind} failed (${(error as Error).name})`)
      }
    }
    return told
  }

  /**
   * Keeps `notification_alerts` of `kind` to what holds now: what ended is
   * deleted (it may go again), what started is recorded and told in one
   * notification. True when one went or was queued.
   */
  private async remember(
    kind: string,
    items: readonly AlertItem[],
    now: Date,
    alert: AlertKind,
  ): Promise<boolean> {
    const a = notificationAlertsTable
    const unique = new Map(items.map((item) => [item.subject, item]))
    const known = new Set(
      (
        await this.database.db
          .select({ subject: a.subject })
          .from(a)
          .where(eq(a.kind, kind))
      ).map((row) => row.subject),
    )
    const ended = [...known].filter((subject) => !unique.has(subject))
    if (ended.length > 0) {
      await this.database.db
        .delete(a)
        .where(and(eq(a.kind, kind), inArray(a.subject, ended)))
      if (alert.withdrawOnceOver) {
        for (const subject of await this.withdraw(kind)) known.delete(subject)
      }
    }
    const started = [...unique.values()].filter(
      (item) => !known.has(item.subject),
    )
    if (started.length === 0) return false
    await this.database.db
      .insert(a)
      .values(started.map((item) => ({ kind, subject: item.subject })))
      .onConflictDoNothing()
    const tell = started.filter((item) => !item.silent)
    if (tell.length === 0) return false
    const result = await this.notifications.notify(
      kind,
      alert.message(tell),
      now,
    )
    return result === 'queued' || result === 'sent'
  }

  /**
   * Drops the waiting notifications of `kind` and forgets the subjects they
   * told: those recorded since the oldest one was queued.
   */
  private async withdraw(kind: string): Promise<string[]> {
    const a = notificationAlertsTable
    const q = notificationQueueTable
    const dropped = await this.database.db
      .delete(q)
      .where(eq(q.kind, kind))
      .returning({ createdAt: q.createdAt })
    if (dropped.length === 0) return []
    const oldest = dropped.reduce(
      (first, { createdAt }) => (createdAt < first ? createdAt : first),
      dropped[0].createdAt,
    )
    const forgotten = await this.database.db
      .delete(a)
      .where(and(eq(a.kind, kind), gte(a.createdAt, oldest)))
      .returning({ subject: a.subject })
    return forgotten.map((row) => row.subject)
  }

  /** The user's settings of every kind, with their scopes. */
  private async settings() {
    const s = notificationSettingsTable
    const [rows, scopes] = await Promise.all([
      this.database.db
        .select({
          kind: s.kind,
          enabled: s.enabled,
          thresholdPercent: s.thresholdPercent,
          thresholdCents: s.thresholdCents,
          delayDays: s.delayDays,
        })
        .from(s),
      this.database.db
        .select({
          kind: notificationScopesTable.kind,
          categoryId: notificationScopesTable.categoryId,
          accountId: notificationScopesTable.accountId,
        })
        .from(notificationScopesTable),
    ])
    const ids = new Map<string, string[]>()
    for (const row of scopes) {
      const id = row.categoryId ?? row.accountId
      if (id !== null) ids.set(row.kind, [...(ids.get(row.kind) ?? []), id])
    }
    const byKind = new Map<
      string,
      Partial<(typeof rows)[number]> & { scopeIds: string[] }
    >()
    for (const row of rows) {
      byKind.set(row.kind, { ...row, scopeIds: ids.get(row.kind) ?? [] })
    }
    for (const [kind, scopeIds] of ids) {
      if (!byKind.has(kind)) byKind.set(kind, { scopeIds })
    }
    return byKind
  }

  /**
   * The current owner and what their data looks like: the latest change and
   * the row count of every table an alert reads, and today (Paris), so a
   * run with nothing new costs one query.
   */
  private async stamp(now: Date): Promise<{
    user: string | null
    stamp: string
  }> {
    const tables = [
      'transactions',
      'budgets',
      'accounts',
      'balance_snapshots',
      'envelopes',
      'envelope_movements',
      'recurring_items',
      'series_rows',
      'bank_connections',
      'bank_connection_accounts',
      'notification_settings',
      'notification_scopes',
    ]
    const parts = tables.map(
      (table) =>
        `(select coalesce(max(updated_at)::text, '') || '#' || count(*) from ${table})`,
    )
    const [row] = await this.database.db.execute<{
      user: string | null
      stamp: string
    }>(
      sql.raw(
        `select app_user_id()::text as "user", concat_ws('|', ${parts.join(', ')}) as stamp`,
      ),
    )
    return {
      user: row?.user ?? null,
      stamp: `${parisClock(now).date}|${row?.stamp ?? ''}`,
    }
  }
}

/** A name a notification may show: readable, short, without figures. */
export function shownName(name: string | null | undefined): string | null {
  if (!name || name === LOCKED_TEXT || name === UNREADABLE_TEXT) return null
  const trimmed = name.trim()
  if (trimmed === '' || trimmed.length > 40) return null
  return isSafeNotificationText(trimmed) && !/[0-9]{3}/.test(trimmed)
    ? trimmed
    : null
}

/** « Courses, Restaurants et 2 autres », at most `shown` names. */
export function listNames(names: readonly string[], shown = 2): string {
  if (names.length <= shown) {
    return names.length <= 1
      ? (names[0] ?? '')
      : `${names.slice(0, -1).join(', ')} et ${names[names.length - 1]}`
  }
  const rest = names.length - shown
  return `${names.slice(0, shown).join(', ')} et ${rest} ${rest === 1 ? 'autre' : 'autres'}`
}
