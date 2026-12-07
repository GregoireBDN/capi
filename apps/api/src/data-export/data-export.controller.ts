import {
  Controller,
  Get,
  Header,
  HttpException,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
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
import type { FastifyReply, FastifyRequest } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import type { RequestUser } from '#/auth/request-user'
import { DocumentsService } from '#/documents/documents.service'
import { MEDIA_TYPE_EXTENSIONS } from '#/documents/media-type'
import { VaultService } from '#/documents/vault.service'
import {
  THROTTLE_LIMITS,
  THROTTLE_TTL,
  ACCOUNT_LIMITS,
} from '#/throttle.config'
import { DataExportSummaryDto } from './data-export.dto'
import { DataExportService, type ExportedDocument } from './data-export.service'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'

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
  constructor(
    private readonly dataExport: DataExportService,
    private readonly vault: VaultService,
    private readonly documents: DocumentsService,
  ) {}

  /** The vault's PDFs in clear when this session opened it (#789). */
  private async vaultDocuments(
    user: RequestUser,
    req: FastifyRequest,
  ): Promise<ExportedDocument[] | null> {
    let keys
    try {
      keys = await this.vault.use(user.sub, req)
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 423) {
        return null
      }
      throw error
    }
    return (await this.documents.everything(keys, user.sub)).map(
      ({ view, content }) => ({
        title: view.title || 'document',
        day: view.periodEnd ?? view.createdAt.toISOString().slice(0, 10),
        extension: MEDIA_TYPE_EXTENSIONS[view.mediaType],
        content,
      }),
    )
  }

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
  @ThrottlePerAccount(ACCOUNT_LIMITS.dataExport)
  @ApiOperation({
    summary: 'Download every data of the signed-in user as a zip',
    description:
      "One CSV per table, the bank rows of each bank account in the standard import format, a readable list of operations, and the vault's PDFs when this session opened it (#789). Needs a fresh session: a password or passkey sign-in within the last 5 minutes.",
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
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    const { fileName, zip } = await this.dataExport.archive(
      new Date(),
      await this.vaultDocuments(user, req),
    )
    void reply
      .header('Content-Type', 'application/zip')
      .header('Content-Disposition', `attachment; filename="${fileName}"`)
      .header('Cache-Control', 'no-store')
    return zip
  }
}
