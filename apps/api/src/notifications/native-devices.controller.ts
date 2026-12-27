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
import { JwtGuard, TokenAccess } from '#/auth'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import {
  NativeDeviceDto,
  RegisterNativeDeviceDto,
  TestNativePushResultDto,
} from './native-devices.dto'
import { NativePushService } from './native-push.service'
import type { NativeDeviceRow } from './notifications.schema'

/** « Envoyer un essai »: what the test notification shows. */
const TEST_PUSH = {
  title: 'Essai',
  body: 'Les notifications de Capi arrivent bien.',
  url: '/settings',
} as const

/**
 * The phones the installed app notifies (#1501; their screen: #1352).
 * Session only: an access token neither registers a phone nor pushes.
 */
@ApiTags('Notifications')
@Controller('notifications/native-devices')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class NativeDevicesController {
  constructor(private readonly push: NativePushService) {}

  @Get()
  @ApiOperation({ summary: 'The phones the installed app notifies' })
  @ApiOkResponse({ type: NativeDeviceDto, isArray: true })
  async devices(): Promise<NativeDeviceDto[]> {
    return (await this.push.devices()).map(toDto)
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: 'Register this phone (or renew its name and push service)',
  })
  @ApiBody({ type: RegisterNativeDeviceDto })
  @ApiOkResponse({ type: NativeDeviceDto })
  @ApiBadRequestResponse()
  async register(
    @Body() body: RegisterNativeDeviceDto,
  ): Promise<NativeDeviceDto> {
    const row = await this.push.register({
      token: body.token,
      model: body.model,
      environment: body.environment,
      deviceName: body.deviceName.trim() || 'Appareil',
    })
    return toDto(row)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: '« Retirer »: this phone no longer receives the notifications',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async remove(@Param('id', new ParseUUIDPipe()) id: string): Promise<void> {
    if (!(await this.push.remove(id))) throw new NotFoundException()
  }

  @Post(':id/test')
  @HttpCode(200)
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.testPush } })
  @ApiOperation({
    summary: '« Envoyer un essai »: a notification to this phone',
    description:
      'Right away, whatever the quiet hours: the user is holding the phone.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiOkResponse({ type: TestNativePushResultDto })
  @ApiNotFoundResponse()
  async test(
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<TestNativePushResultDto> {
    const device = (await this.push.devices()).find((row) => row.id === id)
    if (!device) throw new NotFoundException()
    if (!this.push.enabled) return { status: 'off' }
    return { status: await this.push.sendTo('test', device, { ...TEST_PUSH }) }
  }
}

function toDto(row: NativeDeviceRow): NativeDeviceDto {
  return {
    id: row.id,
    deviceName: row.deviceName,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
    lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
  }
}
