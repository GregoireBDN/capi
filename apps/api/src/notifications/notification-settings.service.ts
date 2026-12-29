import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common'
import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { accountsTable } from '#/database/schema'
import { BANK_ACCOUNT_TYPES } from '#/database/schema/domain-enums'
import type { NotificationChannel } from '#/database/schema/domain-enums'
import { categoriesTable } from '#/database/schema'
import { DatabaseService } from '#/database/database.service'
import { DEFAULT_PREFERENCES } from './notification-clock'
import {
  ENVELOPE_DUE_DAYS_CHOICES,
  EXPECTED_LATE_DAYS_CHOICES,
  isLockedKind,
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_KINDS,
  type NotificationFamily,
  type NotificationKindDefinition,
} from './notification-kinds'
import type {
  NotificationKindSettingDto,
  NotificationPreferencesDto,
  NotificationSettingsDto,
  UpdateNotificationKindDto,
} from './notifications.dto'
import {
  notificationPreferencesTable,
  notificationScopesTable,
  notificationSettingsTable,
} from './notifications.schema'

/** The delays each kind offers (#725), checked by the API. */
const DELAY_DAYS_CHOICES: Readonly<Record<string, readonly number[]>> = {
  envelope_due: ENVELOPE_DUE_DAYS_CHOICES,
  expected_not_arrived: EXPECTED_LATE_DAYS_CHOICES,
}

/**
 * Réglages › Notifications (#722), as the current owner: every kind of the
 * catalogue with the user's choice or its defaults (no row = defaults, so a
 * kind added later starts with its own), quiet hours and the daily digest.
 * Security kinds stay on, at least by email (the database checks it too).
 */
@Injectable()
export class NotificationSettingsService {
  private readonly kinds: Readonly<Record<string, NotificationKindDefinition>>

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Optional()
    @Inject(NOTIFICATION_CATALOGUE)
    kinds?: Readonly<Record<string, NotificationKindDefinition>>,
  ) {
    this.kinds = kinds ?? NOTIFICATION_KINDS
  }

  async read(): Promise<NotificationSettingsDto> {
    const rows = await this.database.db.select().from(notificationSettingsTable)
    const byKind = new Map(rows.map((row) => [row.kind, row]))
    const scopes = await this.scopes()
    return {
      ...(await this.preferences()),
      kinds: Object.entries(this.kinds).map(([kind, definition]) =>
        toDto(kind, definition, byKind.get(kind), scopes.get(kind)),
      ),
    }
  }

  /**
   * « Ne plus recevoir » from an email (#580): the kind stops by email, as
   * the current owner. Set to both, it stays on the phone; by email only, it
   * is turned off. Security ones never stop (400).
   */
  async stopEmail(kind: string): Promise<{ stillOnPhone: boolean }> {
    const definition = this.kinds[kind]
    if (!definition) throw new BadRequestException('Unknown notification')
    if (isLockedKind(kind)) {
      throw new BadRequestException(
        'Security notifications stay on, at least by email',
      )
    }
    const current = (await this.read()).kinds.find((k) => k.kind === kind)!
    if (!current.enabled || current.channel === 'push') {
      return { stillOnPhone: current.enabled }
    }
    const onPhone = current.channel === 'both'
    await this.updateKind({
      kind,
      enabled: onPhone,
      channel: onPhone ? 'push' : current.channel,
    })
    return { stillOnPhone: onPhone }
  }

  async updateKind(
    body: UpdateNotificationKindDto,
  ): Promise<NotificationKindSettingDto> {
    const definition = this.kinds[body.kind]
    if (!definition) throw new BadRequestException('Unknown notification')
    if (isLockedKind(body.kind) && (!body.enabled || body.channel === 'push')) {
      throw new BadRequestException(
        'Security notifications stay on, at least by email',
      )
    }
    const reminder = definition.reminder
    if (
      !reminder &&
      (body.remindAtMinute !== undefined || body.remindDays !== undefined)
    ) {
      throw new BadRequestException('Not a reminder')
    }
    const unoffered =
      (definition.onlyIfNothingNoted === undefined &&
        body.onlyIfNothingNoted !== undefined) ||
      (!reminder?.defaultDayOfMonth && body.remindDayOfMonth !== undefined) ||
      (!definition.staleAfterDays && body.staleAfterDays !== undefined) ||
      (!definition.minCount && body.minCount !== undefined) ||
      (definition.thresholdPercent === undefined &&
        body.thresholdPercent !== undefined) ||
      (definition.thresholdCents === undefined &&
        body.thresholdCents !== undefined) ||
      (body.delayDays !== undefined &&
        !DELAY_DAYS_CHOICES[body.kind]?.includes(body.delayDays)) ||
      (definition.scope === undefined && body.scopeIds !== undefined)
    if (unoffered) {
      throw new BadRequestException('No such option for this notification')
    }
    const options = {
      ...(body.onlyIfNothingNoted === undefined
        ? {}
        : { onlyIfNothingNoted: body.onlyIfNothingNoted }),
      ...(body.remindDayOfMonth === undefined
        ? {}
        : { remindDayOfMonth: body.remindDayOfMonth }),
      ...(body.staleAfterDays === undefined
        ? {}
        : { staleAfterDays: body.staleAfterDays }),
      ...(body.minCount === undefined ? {} : { minCount: body.minCount }),
      ...(body.thresholdPercent === undefined
        ? {}
        : { thresholdPercent: body.thresholdPercent }),
      ...(body.thresholdCents === undefined
        ? {}
        : { thresholdCents: body.thresholdCents }),
      ...(body.delayDays === undefined ? {} : { delayDays: body.delayDays }),
    }
    if (body.enabled) await this.forgetPause(definition.family)
    if (body.scopeIds !== undefined && definition.scope) {
      await this.replaceScope(body.kind, definition.scope, body.scopeIds)
    }
    const remindAtMinute = reminder
      ? (body.remindAtMinute ??
        sql`coalesce(${notificationSettingsTable.remindAtMinute}, ${reminder.defaultAtMinute})`)
      : null
    const remindDays = reminder
      ? (body.remindDays ??
        sql`coalesce(${notificationSettingsTable.remindDays}, ${reminder.defaultDays})`)
      : null
    const [row] = await this.database.db
      .insert(notificationSettingsTable)
      .values({
        kind: body.kind,
        enabled: body.enabled,
        channel: body.channel,
        remindAtMinute: reminder
          ? (body.remindAtMinute ?? reminder.defaultAtMinute)
          : null,
        remindDays: reminder ? (body.remindDays ?? reminder.defaultDays) : null,
        ...options,
      })
      .onConflictDoUpdate({
        target: [
          notificationSettingsTable.userId,
          notificationSettingsTable.kind,
        ],
        set: {
          enabled: body.enabled,
          channel: body.channel,
          remindAtMinute,
          remindDays,
          ...options,
        },
      })
      .returning()
    return toDto(
      body.kind,
      definition,
      row,
      (await this.scopes(body.kind)).get(body.kind),
    )
  }

  /**
   * A kind switched on by hand (#1645): what its subject had paused stays
   * off, the user now chooses one by one.
   */
  private async forgetPause(family: NotificationFamily): Promise<void> {
    await this.database.db
      .update(notificationSettingsTable)
      .set({ paused: false })
      .where(
        and(
          notificationSettingsTable.paused,
          inArray(notificationSettingsTable.kind, this.kindsOf(family)),
        ),
      )
  }

  private kindsOf(family: NotificationFamily): string[] {
    return Object.keys(this.kinds).filter(
      (kind) => this.kinds[kind].family === family,
    )
  }

  /**
   * A whole subject on or off (#1645). Off, the kinds that were on are
   * paused; on again, they come back as they were. A subject with nothing
   * paused starts with its default kinds, or all of them when none is on by
   * default. Security never stops (400).
   */
  async switchFamily(
    family: NotificationFamily,
    enabled: boolean,
  ): Promise<NotificationSettingsDto> {
    if (family === 'security') {
      throw new BadRequestException('Security notifications stay on')
    }
    const kinds = (await this.read()).kinds.filter((k) => k.family === family)
    const on = kinds.filter((k) => k.enabled)
    if (enabled && on.length === 0) await this.resume(kinds)
    if (!enabled && on.length > 0) {
      for (const { kind, channel } of on)
        await this.updateKind({ kind, channel, enabled: false })
      await this.database.db
        .update(notificationSettingsTable)
        .set({ paused: true })
        .where(
          inArray(
            notificationSettingsTable.kind,
            on.map((k) => k.kind),
          ),
        )
    }
    return this.read()
  }

  private async resume(
    kinds: readonly NotificationKindSettingDto[],
  ): Promise<void> {
    const back = await this.database.db
      .update(notificationSettingsTable)
      .set({ enabled: true, paused: false })
      .where(
        and(
          notificationSettingsTable.paused,
          inArray(
            notificationSettingsTable.kind,
            kinds.map((k) => k.kind),
          ),
        ),
      )
      .returning({ kind: notificationSettingsTable.kind })
    if (back.length > 0) return
    const usual = kinds.filter((k) => this.kinds[k.kind].defaultEnabled)
    for (const { kind, channel } of usual.length > 0 ? usual : kinds)
      await this.updateKind({ kind, channel, enabled: true })
  }

  /**
   * « Recevoir par » (#1645): one way for every notification but the
   * security ones, which keep theirs. Each can still be changed after.
   */
  async setChannel(
    channel: NotificationChannel,
  ): Promise<NotificationSettingsDto> {
    for (const { kind, enabled, locked, ...now } of (await this.read()).kinds)
      if (!locked && now.channel !== channel)
        await this.changeChannel(kind, enabled, channel)
    return this.read()
  }

  /** Its row when it has one, so a paused kind stays paused. */
  private async changeChannel(
    kind: string,
    enabled: boolean,
    channel: NotificationChannel,
  ): Promise<void> {
    const changed = await this.database.db
      .update(notificationSettingsTable)
      .set({ channel })
      .where(eq(notificationSettingsTable.kind, kind))
      .returning({ kind: notificationSettingsTable.kind })
    if (changed.length === 0) await this.updateKind({ kind, enabled, channel })
  }

  /** The categories or accounts each kind was narrowed to (#725). */
  private async scopes(kind?: string): Promise<Map<string, string[]>> {
    const s = notificationScopesTable
    const rows = await this.database.db
      .select({
        kind: s.kind,
        categoryId: s.categoryId,
        accountId: s.accountId,
      })
      .from(s)
      .where(kind === undefined ? undefined : eq(s.kind, kind))
      .orderBy(s.createdAt, s.id)
    const byKind = new Map<string, string[]>()
    for (const row of rows) {
      const id = row.categoryId ?? row.accountId
      if (id === null) continue
      byKind.set(row.kind, [...(byKind.get(row.kind) ?? []), id])
    }
    return byKind
  }

  /**
   * Replaces what `kind` watches (#725): the user's expense categories or
   * bank accounts only (400 otherwise); empty = all of them.
   */
  private async replaceScope(
    kind: string,
    scope: 'categories' | 'accounts',
    ids: readonly string[],
  ): Promise<void> {
    const wanted = [...new Set(ids)]
    if (wanted.length > 0) {
      const found =
        scope === 'categories'
          ? await this.database.db
              .select({ id: categoriesTable.id })
              .from(categoriesTable)
              .where(
                and(
                  inArray(categoriesTable.id, wanted),
                  eq(categoriesTable.kind, 'expense'),
                ),
              )
          : await this.database.db
              .select({ id: accountsTable.id })
              .from(accountsTable)
              .where(
                and(
                  inArray(accountsTable.id, wanted),
                  inArray(accountsTable.type, [...BANK_ACCOUNT_TYPES]),
                  isNull(accountsTable.archivedAt),
                ),
              )
      if (found.length !== wanted.length) {
        throw new BadRequestException(
          scope === 'categories'
            ? 'Unknown expense category'
            : 'Unknown bank account',
        )
      }
    }
    await this.database.db
      .delete(notificationScopesTable)
      .where(eq(notificationScopesTable.kind, kind))
    if (wanted.length === 0) return
    await this.database.db
      .insert(notificationScopesTable)
      .values(
        wanted.map((id) =>
          scope === 'categories'
            ? { kind, categoryId: id }
            : { kind, accountId: id },
        ),
      )
  }

  async updatePreferences(
    body: NotificationPreferencesDto,
  ): Promise<NotificationPreferencesDto> {
    if (body.quietStartMinute === body.quietEndMinute) {
      throw new BadRequestException('Quiet hours need a start and an end')
    }
    const values = {
      quietHoursEnabled: body.quietHoursEnabled,
      quietStartMinute: body.quietStartMinute,
      quietEndMinute: body.quietEndMinute,
      digestEnabled: body.digestEnabled,
      digestMinute: body.digestMinute,
    }
    await this.database.db
      .insert(notificationPreferencesTable)
      .values(values)
      .onConflictDoUpdate({
        target: notificationPreferencesTable.userId,
        set: values,
      })
    return values
  }

  private async preferences(): Promise<NotificationPreferencesDto> {
    const [row] = await this.database.db
      .select()
      .from(notificationPreferencesTable)
      .limit(1)
    const {
      quietHoursEnabled,
      quietStartMinute,
      quietEndMinute,
      digestEnabled,
      digestMinute,
    } = row ?? DEFAULT_PREFERENCES
    return {
      quietHoursEnabled,
      quietStartMinute,
      quietEndMinute,
      digestEnabled,
      digestMinute,
    }
  }
}

function toDto(
  kind: string,
  definition: NotificationKindDefinition,
  row?: {
    enabled: boolean
    channel: NotificationKindSettingDto['channel']
    remindAtMinute: number | null
    remindDays: number | null
    onlyIfNothingNoted: boolean | null
    remindDayOfMonth: number | null
    staleAfterDays: number | null
    minCount: number | null
    thresholdPercent: number | null
    thresholdCents: number | null
    delayDays: number | null
  },
  scopeIds: readonly string[] = [],
): NotificationKindSettingDto {
  const reminder = definition.reminder
  return {
    kind,
    family: definition.family,
    live: definition.live,
    locked: isLockedKind(kind),
    enabled: row?.enabled ?? definition.defaultEnabled,
    channel: row?.channel ?? definition.defaultChannel,
    reminder: reminder !== undefined,
    remindAtMinute: reminder
      ? (row?.remindAtMinute ?? reminder.defaultAtMinute)
      : null,
    remindDays: reminder ? (row?.remindDays ?? reminder.defaultDays) : null,
    onlyIfNothingNoted:
      definition.onlyIfNothingNoted === undefined
        ? null
        : (row?.onlyIfNothingNoted ?? definition.onlyIfNothingNoted),
    remindDayOfMonth: reminder?.defaultDayOfMonth
      ? (row?.remindDayOfMonth ?? reminder.defaultDayOfMonth)
      : null,
    staleAfterDays: definition.staleAfterDays
      ? (row?.staleAfterDays ?? definition.staleAfterDays)
      : null,
    minCount: definition.minCount
      ? (row?.minCount ?? definition.minCount)
      : null,
    thresholdPercent:
      definition.thresholdPercent === undefined
        ? null
        : (row?.thresholdPercent ?? definition.thresholdPercent),
    thresholdCents:
      definition.thresholdCents === undefined
        ? null
        : (row?.thresholdCents ?? definition.thresholdCents),
    delayDays:
      definition.delayDays === undefined
        ? null
        : (row?.delayDays ?? definition.delayDays),
    scope: definition.scope ?? null,
    scopeIds: definition.scope ? [...scopeIds] : [],
  }
}
