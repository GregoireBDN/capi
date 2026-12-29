import { BadRequestException, Injectable } from '@nestjs/common'
import { and, eq, inArray } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import type { NotificationChannel } from '#/database/schema/domain-enums'
import {
  NOTIFICATION_KINDS,
  type NotificationFamily,
} from './notification-kinds'
import { NotificationSettingsService } from './notification-settings.service'
import type {
  NotificationKindSettingDto,
  NotificationSettingsDto,
  UpdateNotificationKindDto,
} from './notifications.dto'
import { notificationSettingsTable } from './notifications.schema'

/**
 * Réglages › Notifications by subject (#1645, the owner's « Cinq
 * interrupteurs »), as the current owner: one switch turns a whole family
 * off and brings it back as it was, one choice says where all of them go.
 * Each notification still has its own row, and a paused one is off for
 * every sender: nothing else needs to know.
 */
@Injectable()
export class NotificationSubjectsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: NotificationSettingsService,
  ) {}

  /**
   * One notification, as the user chose it. Switched on by hand, what its
   * subject had paused stays off: they now choose one by one.
   */
  async changeKind(
    body: UpdateNotificationKindDto,
  ): Promise<NotificationKindSettingDto> {
    const family = Object.hasOwn(NOTIFICATION_KINDS, body.kind)
      ? NOTIFICATION_KINDS[body.kind].family
      : undefined
    if (body.enabled && family) {
      await this.database.db
        .update(notificationSettingsTable)
        .set({ paused: false })
        .where(pausedOf(kindsOf(family)))
    }
    return this.settings.updateKind(body)
  }

  /**
   * A whole subject on or off. Off, the kinds that were on are paused; on
   * again, they come back. A subject with nothing paused starts with its
   * default kinds, or all of them when none is on by default. Security
   * never stops (400).
   */
  async switchFamily(
    family: NotificationFamily,
    enabled: boolean,
  ): Promise<NotificationSettingsDto> {
    if (family === 'security') {
      throw new BadRequestException('Security notifications stay on')
    }
    const now = await this.settings.read()
    const kinds = now.kinds.filter((k) => k.family === family)
    const on = kinds.filter((k) => k.enabled)
    if (enabled && on.length === 0) await this.resume(kinds)
    if (!enabled && on.length > 0) await this.pause(on)
    return this.settings.read()
  }

  private async pause(
    on: readonly NotificationKindSettingDto[],
  ): Promise<void> {
    for (const { kind, channel } of on)
      await this.settings.updateKind({ kind, channel, enabled: false })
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

  private async resume(
    kinds: readonly NotificationKindSettingDto[],
  ): Promise<void> {
    const back = await this.database.db
      .update(notificationSettingsTable)
      .set({ enabled: true, paused: false })
      .where(pausedOf(kinds.map((k) => k.kind)))
      .returning({ kind: notificationSettingsTable.kind })
    if (back.length > 0) return
    const usual = kinds.filter((k) => NOTIFICATION_KINDS[k.kind].defaultEnabled)
    for (const { kind, channel } of usual.length > 0 ? usual : kinds)
      await this.settings.updateKind({ kind, channel, enabled: true })
  }

  /**
   * « Recevoir par »: one way for every notification but the security ones,
   * which keep theirs. Each can still be changed after.
   */
  async setChannel(
    channel: NotificationChannel,
  ): Promise<NotificationSettingsDto> {
    const { kinds } = await this.settings.read()
    for (const setting of kinds)
      if (!setting.locked && setting.channel !== channel)
        await this.changeChannel(setting, channel)
    return this.settings.read()
  }

  /** Its row when it has one, so a paused kind stays paused. */
  private async changeChannel(
    { kind, enabled }: NotificationKindSettingDto,
    channel: NotificationChannel,
  ): Promise<void> {
    const changed = await this.database.db
      .update(notificationSettingsTable)
      .set({ channel })
      .where(eq(notificationSettingsTable.kind, kind))
      .returning({ kind: notificationSettingsTable.kind })
    if (changed.length === 0)
      await this.settings.updateKind({ kind, enabled, channel })
  }
}

const kindsOf = (family: NotificationFamily): string[] =>
  Object.keys(NOTIFICATION_KINDS).filter(
    (kind) => NOTIFICATION_KINDS[kind].family === family,
  )

const pausedOf = (kinds: string[]) =>
  and(
    notificationSettingsTable.paused,
    inArray(notificationSettingsTable.kind, kinds),
  )
