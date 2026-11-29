import { Controller, Get, Header, Res, UseGuards } from '@nestjs/common'
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import { DataExportSummaryDto } from './data-export.dto'
import { DataExportService } from './data-export.service'

const EXPORT_THROTTLE = {
  default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.dataExport },
}

/**
 * « Télécharger mes données » (#548): the session's user only, never an
 * access token (an archive of everything is not a read a token should make).
 */
@ApiTags('Data export')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@TokenAccess('none')
@Controller('data-export')
export class DataExportController {
  constructor(private readonly dataExport: DataExportService) {}

  @Get('summary')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Count what the archive will hold' })
  @ApiOkResponse({ type: DataExportSummaryDto })
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  summary(): Promise<DataExportSummaryDto> {
    return this.dataExport.summary()
  }

  @Get()
  @UseGuards(FreshAuthGuard)
  @Throttle(EXPORT_THROTTLE)
  @ApiOperation({
    summary: 'Download every data of the signed-in user as a zip',
    description:
      'One CSV per table, the bank rows of each bank account in the standard import format and a readable list of operations. Needs a fresh session: a password or passkey sign-in within the last 5 minutes.',
  })
  @ApiProduces('application/zip')
  @ApiOkResponse({
    description: 'The zip archive.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  async download(
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    const { fileName, zip } = await this.dataExport.archive()
    void reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${fileName}"`)
      .header('Cache-Control', 'no-store')
    return zip
  }
}
