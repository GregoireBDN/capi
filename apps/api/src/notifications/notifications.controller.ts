import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { eq, sql } from 'drizzle-orm'
import { TokenAccess, JwtGuard } from '#/auth'
import { DatabaseService } from '#/database/database.service'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import { NotificationSettingsService } from './notification-settings.service'
import {
  NotificationKindSettingDto,
  NotificationPreferencesDto,
  NotificationSettingsDto,
  PushDeviceDto,
  PushKeyDto,
  UpdateNotificationKindDto,
  SubscribePushDto,
  TestPushDto,
  TestPushResultDto,
} from './notifications.dto'
import {
  NotificationChannelDto,
  SwitchNotificationFamilyDto,
} from './notification-subjects.dto'
import { NotificationSubjectsService } from './notification-subjects.service'
import {
  pushSubscriptionsTable,
  type PushSubscriptionRow,
} from './notifications.schema'
import { WebPushService } from './web-push.service'

/** « Envoyer un essai »: what the test push shows. */
const TEST_PUSH = {
  title: 'Essai',
  body: 'Les notifications de Capi arrivent bien.',
  url: '/settings',
} as const

/**
 * The devices that receive the notifications (#721; their screen: #722).
 * Session only: an access token neither subscribes a device nor pushes.
 */
@ApiTags('Notifications')
@Controller('notifications')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class NotificationsController {
  constructor(
    private readonly database: DatabaseService,
    private readonly push: WebPushService,
    private readonly settings: NotificationSettingsService,
    private readonly subjects: NotificationSubjectsService,
  ) {}

  @Get('settings')
  @ApiOperation({
    summary:
      'Réglages › Notifications: every notification, quiet hours, digest',
  })
  @ApiOkResponse({ type: NotificationSettingsDto })
  readSettings(): Promise<NotificationSettingsDto> {
    return this.settings.read()
  }

  @Put('settings/kind')
  @ApiOperation({
    summary: 'One notification: on or off, channel, a reminder’s time and days',
    description: 'Security notifications stay on, at least by email.',
  })
  @ApiBody({ type: UpdateNotificationKindDto })
  @ApiOkResponse({ type: NotificationKindSettingDto })
  @ApiBadRequestResponse()
  updateKind(
    @Body() body: UpdateNotificationKindDto,
  ): Promise<NotificationKindSettingDto> {
    return this.subjects.changeKind(body)
  }

  @Put('settings/family')
  @ApiOperation({
    summary: 'A whole subject on or off, its choices kept for next time',
    description: 'Security stays on (400).',
  })
  @ApiBody({ type: SwitchNotificationFamilyDto })
  @ApiOkResponse({ type: NotificationSettingsDto })
  @ApiBadRequestResponse()
  switchFamily(
    @Body() body: SwitchNotificationFamilyDto,
  ): Promise<NotificationSettingsDto> {
    return this.subjects.switchFamily(body.family, body.enabled)
  }

  @Put('settings/channel')
  @ApiOperation({
    summary: '« Recevoir par »: one way for all but the security ones',
  })
  @ApiBody({ type: NotificationChannelDto })
  @ApiOkResponse({ type: NotificationSettingsDto })
  @ApiBadRequestResponse()
  setChannel(
    @Body() body: NotificationChannelDto,
  ): Promise<NotificationSettingsDto> {
    return this.subjects.setChannel(body.channel)
  }

  @Put('settings/preferences')
  @ApiOperation({ summary: '« Ne pas déranger » and « Résumé du jour »' })
  @ApiBody({ type: NotificationPreferencesDto })
  @ApiOkResponse({ type: NotificationPreferencesDto })
  @ApiBadRequestResponse()
  updatePreferences(
    @Body() body: NotificationPreferencesDto,
  ): Promise<NotificationPreferencesDto> {
    return this.settings.updatePreferences(body)
  }

  @Get('push-key')
  @ApiOperation({ summary: "The server's Web Push public key" })
  @ApiOkResponse({ type: PushKeyDto })
  async pushKey(): Promise<PushKeyDto> {
    return { publicKey: await this.push.publicKey() }
  }

  @Get('devices')
  @ApiOperation({ summary: 'The devices that receive the notifications' })
  @ApiOkResponse({ type: PushDeviceDto, isArray: true })
  async devices(): Promise<PushDeviceDto[]> {
    return (await this.push.devices()).map(toDto)
  }

  @Post('devices')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Subscribe this device (or renew its keys and name)',
  })
  @ApiBody({ type: SubscribePushDto })
  @ApiOkResponse({ type: PushDeviceDto })
  async subscribe(@Body() body: SubscribePushDto): Promise<PushDeviceDto> {
    const [row] = await this.database.db
      .insert(pushSubscriptionsTable)
      .values({
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        deviceName: body.deviceName.trim() || 'Appareil',
      })
      .onConflictDoUpdate({
        target: [
          pushSubscriptionsTable.userId,
          pushSubscriptionsTable.endpoint,
        ],
        set: {
          p256dh: body.keys.p256dh,
          auth: body.keys.auth,
          deviceName: sql`excluded.device_name`,
        },
      })
      .returning()
    return toDto(row)
  }

  @Delete('devices/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: '« Retirer »: this device no longer receives the notifications',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async removeDevice(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    const removed = await this.database.db
      .delete(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.id, id))
      .returning({ id: pushSubscriptionsTable.id })
    if (removed.length === 0) throw new NotFoundException()
  }

  @Post('test')
  @HttpCode(200)
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.testPush } })
  @ApiOperation({
    summary: '« Envoyer un essai »: a push to the calling device',
    description:
      'Right away, whatever the quiet hours: the user is holding the device.',
  })
  @ApiBody({ type: TestPushDto })
  @ApiOkResponse({ type: TestPushResultDto })
  async test(@Body() body: TestPushDto): Promise<TestPushResultDto> {
    const [device] = await this.database.db
      .select()
      .from(pushSubscriptionsTable)
      .where(eq(pushSubscriptionsTable.endpoint, body.endpoint))
      .limit(1)
    if (!device) return { status: 'unknown_device' }
    return { status: await this.push.sendTo('test', device, { ...TEST_PUSH }) }
  }
}

function toDto(row: PushSubscriptionRow): PushDeviceDto {
  return {
    id: row.id,
    deviceName: row.deviceName,
    endpoint: row.endpoint,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  }
}
