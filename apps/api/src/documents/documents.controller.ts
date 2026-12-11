import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import type { RequestUser } from '#/auth/request-user'
import {
  IMPORT_FILE_FIELD,
  readMultipartUpload,
} from '#/imports/upload/multipart'
import {
  DocumentDto,
  FileDocumentBodyDto,
  FileDocumentFieldsDto,
  FiledDocumentDto,
  UpdateDocumentDto,
  VaultStatusDto,
} from './documents.dto'
import { DOCUMENT_MAX_BYTES } from './documents.schema'
import { type DocumentView, DocumentsService } from './documents.service'
import { MEDIA_TYPE_EXTENSIONS } from './media-type'
import { VaultService } from './vault.service'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

const LOCKED_RESPONSE = {
  status: 423,
  description:
    '`Vault locked`: unlock the vault first. `Data key locked`: this session does not hold the data key. `No data key`: none made yet.',
}

const toDto = (view: DocumentView): DocumentDto => ({
  ...view,
  createdAt: view.createdAt.toISOString(),
})

/** An ASCII file name for the header, the title in UTF-8 beside it. */
function contentDisposition(title: string, extension: string): string {
  const name = `${title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim() || 'document'}.${extension}`
  const ascii = name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '')
  return `inline; filename="${ascii || `document.${extension}`}"; filename*=UTF-8''${encodeURIComponent(name)}`
}

/**
 * The document vault (#789): its lock, then the documents. Session only,
 * except filing: a `write` access token (the MCP's `file_document`, #794)
 * may file a PDF, always sealed to the user's public key, and never lists,
 * opens, changes or deletes one. Listing, opening, changing and deleting
 * need the vault open (423 otherwise); filing does not.
 */
@ApiTags('Documents')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
@UseGuards(JwtGuard)
@TokenAccess('none')
@RequiresModule('documents')
@Controller()
export class DocumentsController {
  constructor(
    private readonly vault: VaultService,
    private readonly documents: DocumentsService,
  ) {}

  private async status(
    user: RequestUser,
    req: FastifyRequest,
  ): Promise<VaultStatusDto> {
    const [openUntil, keys, usage] = await Promise.all([
      this.vault.openUntil(user.sub, req),
      this.vault.sessionKeys(user.sub, req),
      this.documents.usage(),
    ])
    return {
      open: openUntil !== null,
      openUntil: openUntil?.toISOString() ?? null,
      keyUnlocked: keys.dataKey !== null,
      ...usage,
    }
  }

  @Get('vault')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Whether the vault is open, and how full it is' })
  @ApiOkResponse({ type: VaultStatusDto })
  getVault(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<VaultStatusDto> {
    return this.status(user, req)
  }

  @Post('vault/unlock')
  @HttpCode(200)
  @UseGuards(FreshAuthGuard)
  @ApiOperation({
    summary: 'Open the vault for this session',
    description:
      'Needs a fresh session (a passkey, or a password with its second step, within the last 5 minutes) that holds the data key. The vault stays open 5 minutes after its last use, for this session only, and closes at sign-out. Documents filed while it was closed are settled here.',
  })
  @ApiOkResponse({ type: VaultStatusDto })
  @ApiForbiddenResponse({ description: 'Recent authentication required.' })
  @ApiResponse(LOCKED_RESPONSE)
  async unlock(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<VaultStatusDto> {
    const { keys } = await this.vault.unlock(user.sub, req)
    await this.documents.settleSealed(keys, user.sub)
    return this.status(user, req)
  }

  @Post('vault/lock')
  @HttpCode(200)
  @ApiOperation({ summary: 'Close the vault now' })
  @ApiOkResponse({ type: VaultStatusDto })
  async lock(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<VaultStatusDto> {
    await this.vault.lock(user.sub, req)
    return this.status(user, req)
  }

  @Get('documents')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'The documents of the vault, newest first' })
  @ApiOkResponse({ type: DocumentDto, isArray: true })
  @ApiResponse(LOCKED_RESPONSE)
  async list(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<DocumentDto[]> {
    const keys = await this.vault.use(user.sub, req)
    return (await this.documents.list(keys, user.sub)).map(toDto)
  }

  @Post('documents')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @TokenAccess('write')
  @ApiOperation({
    summary: 'File a PDF (or a receipt’s photo, #889) in the vault',
    description:
      'Encrypted at once by its own key, wrapped by the data key (or sealed to the public key when this session does not hold it). The same PDF already kept answers its document with `duplicate: true`. The vault need not be open. A `write` access token (the MCP, #794) may file too, always sealed to the public key, even when it carries the data key: the same PDF is then found at the next unlock.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: FileDocumentBodyDto })
  @ApiCreatedResponse({ type: FiledDocumentDto })
  @ApiBadRequestResponse({
    description:
      'Not a PDF (a receipt: nor a photo), an unknown operation, or invalid fields.',
  })
  @ApiPayloadTooLargeResponse({
    description: 'Over 10 MB, or the vault is full (1 GB).',
  })
  @ApiResponse(LOCKED_RESPONSE)
  async file(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<FiledDocumentDto> {
    const upload = await readMultipartUpload(req, DOCUMENT_MAX_BYTES)
    const fields = plainToInstance(FileDocumentFieldsDto, upload.fields)
    const errors = await validate(fields, {
      whitelist: true,
      forbidNonWhitelisted: true,
    })
    if (errors.length > 0) {
      throw new BadRequestException(
        errors.flatMap((error) => Object.values(error.constraints ?? {})),
      )
    }
    if (!upload.file) {
      throw new BadRequestException(`${IMPORT_FILE_FIELD} is required`)
    }
    const keys = req.accessToken
      ? await this.vault.publicKeyOnly(user.sub)
      : await this.vault.sessionKeys(user.sub, req)
    return this.documents.file(keys, upload.file.buffer, fields)
  }

  @Get('documents/:id/file')
  @ApiParam(ID_PARAM)
  @ApiOperation({
    summary: 'The PDF (or a receipt’s photo, #889) in clear',
    description: 'Never cached (`no-store`), never logged.',
  })
  @ApiProduces(
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
  )
  @ApiOkResponse({ schema: { type: 'string', format: 'binary' } })
  @ApiNotFoundResponse()
  @ApiResponse(LOCKED_RESPONSE)
  async read(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    const keys = await this.vault.use(user.sub, req)
    let document: Awaited<ReturnType<DocumentsService['open']>>
    try {
      document = await this.documents.open(id, keys, user.sub)
    } catch (error) {
      if ((error as { code?: string }).code === 'ENOENT') {
        throw new NotFoundException()
      }
      throw error
    }
    void reply
      .header('Content-Type', document.mediaType)
      .header(
        'Content-Disposition',
        contentDisposition(
          document.title,
          MEDIA_TYPE_EXTENSIONS[document.mediaType],
        ),
      )
      .header('Cache-Control', 'no-store')
      .header('X-Content-Type-Options', 'nosniff')
    return document.content
  }

  @Patch('documents/:id')
  @ApiParam(ID_PARAM)
  @ApiOperation({ summary: 'Rename, move or re-date a document' })
  @ApiBody({ type: UpdateDocumentDto })
  @ApiOkResponse({ type: DocumentDto })
  @ApiNotFoundResponse()
  @ApiResponse(LOCKED_RESPONSE)
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentDto,
    @Req() req: FastifyRequest,
  ): Promise<DocumentDto> {
    const keys = await this.vault.use(user.sub, req)
    return toDto(await this.documents.update(id, keys, user.sub, dto))
  }

  @Delete('documents/:id/link')
  @ApiParam(ID_PARAM)
  @HttpCode(204)
  @ApiOperation({
    summary: 'Take a document off its subscription (#948)',
    description:
      'A cancellation proof leaves its subscription and stays in the vault. The vault need not be open: nothing is read.',
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async unlink(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.documents.unlinkDocument(id)
  }

  @Delete('documents/:id')
  @ApiParam(ID_PARAM)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a document and its file' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiResponse(LOCKED_RESPONSE)
  async remove(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: FastifyRequest,
  ): Promise<void> {
    await this.vault.use(user.sub, req)
    await this.documents.remove(id, user.sub)
  }
}
