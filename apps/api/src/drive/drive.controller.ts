import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger'
import type { FastifyReply } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import type { RequestUser } from '#/auth/request-user'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'
import { DrivePickerDto } from './drive.dto'
import { DriveService } from './drive.service'

/** A Drive file id: letters, digits, `-` and `_`. */
const FILE_ID = /^[A-Za-z0-9_-]{10,200}$/

/**
 * A file from Google Drive (#898). Google's consent is asked by
 * `POST /api/auth/oidc/google/drive`; these routes hand the Picker what it
 * needs and fetch the picked file. Session only: never an access token.
 */
@ApiTags('Drive')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
@UseGuards(JwtGuard)
@TokenAccess('none')
@RequiresModule('documents')
@Controller('drive')
export class DriveController {
  constructor(@Inject(DriveService) private readonly drive: DriveService) {}

  @Get('picker')
  @ApiOperation({
    summary: 'What Google Picker needs',
    description:
      '`available: false` when Drive is not set up (staging, previews, local runs); `accessToken: null` until Google said yes, then for about an hour.',
  })
  @ApiOkResponse({ type: DrivePickerDto })
  picker(@CurrentUser() user: RequestUser): DrivePickerDto {
    const picker = this.drive.picker(user.sub)
    return { ...picker, expiresAt: picker.expiresAt?.toISOString() ?? null }
  }

  @Delete('picker')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Forget the Drive access now (Google drops the token)',
  })
  @ApiNoContentResponse()
  async forget(@CurrentUser() user: RequestUser): Promise<void> {
    await this.drive.forget(user.sub)
  }

  @Get('files/:fileId')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @ApiParam({ name: 'fileId', type: String })
  @ApiOperation({
    summary: 'A file picked in Drive, for the import or the vault',
    description:
      'Its type is read from its bytes (PDF, photo, else text for a CSV), at most 10 MB; the page then sends it to the import preview or the vault like a file from the phone. Its Drive name is in `X-File-Name` (URL-encoded). Never cached, never logged.',
  })
  @ApiProduces(
    'text/csv',
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
  )
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiNotFoundResponse({
    description:
      'No Drive access (ask Google again), or not a file picked through Capi.',
  })
  @ApiPayloadTooLargeResponse()
  @ApiUnsupportedMediaTypeResponse()
  @ApiBadGatewayResponse({ description: 'Drive unreachable.' })
  async file(
    @CurrentUser() user: RequestUser,
    @Param('fileId') fileId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    if (!FILE_ID.test(fileId)) throw new NotFoundException()
    const file = await this.drive.download(user.sub, fileId)
    void reply
      .header('Content-Type', file.mediaType)
      .header('X-File-Name', encodeURIComponent(file.name))
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
    return file.content
  }
}
