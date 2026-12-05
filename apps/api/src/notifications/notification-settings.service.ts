import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
} from '@nestjs/common'
import { sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { DEFAULT_PREFERENCES } from './notification-clock'
import {
  isLockedKind,
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_KINDS,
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
  notificationSettingsTable,
} from './notifications.schema'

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
    return {
      ...(await this.preferences()),
      kinds: Object.entries(this.kinds).map(([kind, definition]) =>
        toDto(kind, definition, byKind.get(kind)),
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
      (!definition.minCount && body.minCount !== undefined)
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
    return toDto(body.kind, definition, row)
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
  },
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
  }
}
