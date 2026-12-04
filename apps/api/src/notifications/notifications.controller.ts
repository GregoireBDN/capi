import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import { eq, sql } from 'drizzle-orm'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { DatabaseService } from '#/database/database.service'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import {
  PushDeviceDto,
  PushKeyDto,
  SubscribePushDto,
  TestPushDto,
  TestPushResultDto,
} from './notifications.dto'
import {
  pushSubscriptionsTable,
  type PushSubscriptionRow,
} from './notifications.schema'
import { WebPushService } from './web-push.service'

/** « Envoyer un essai »: what the test push shows. */
export const TEST_PUSH = {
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
  ) {}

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
