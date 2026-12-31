import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import type { FastifyRequest } from 'fastify'
import { TokenAccess, JwtGuard } from '#/auth'
import {
  DeleteImportResultDto,
  FixImportLineDto,
  IdentifiedDocumentDto,
  IdentifyBodyDto,
  ImportDetailDto,
  ImportSummaryDto,
  PreviewImportBodyDto,
  PreviewImportFieldsDto,
} from './dto/import.dto'
import { CommitImportDto } from './dto/commit-import.dto'
import { ImportsService } from './imports.service'
import { IMPORT_FILE_FIELD, readMultipartUpload } from './upload/multipart'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const
const LINE_PARAM = {
  name: 'lineNumber',
  type: 'integer',
  description: '1-based line in the file.',
} as const

@ApiTags('Imports')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@Controller('imports')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  // Preview and commit are open to `write` tokens for the MCP import tools
  // (#103): they keep the preview → commit flow, dedupe and continuity check.
  // Deleting (discarding or undoing) an import stays session-only.
  @Post('preview')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Upload a bank export and preview it',
    description:
      "Reads the file with its format (the CIC, BNP Paribas, LCL or Trade Republic export, the standard cash format, a saved import profile, recognised from the header or layout unless `source` / `profileId` say it, or a CIC statement PDF, read on the server, the statement of the account's kind when it holds several), parses it, classifies every row (new / duplicate / conflict) against the account, proposes categories and checks the running balance. Stores a pending import; no transaction is written until `POST /imports/{id}/commit`. Pending previews older than 24 h are discarded when a new one is made.",
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: PreviewImportBodyDto })
  @ApiCreatedResponse({ type: ImportDetailDto })
  @ApiBadRequestResponse({
    description:
      'Missing file or fields, unrecognised format (`Unrecognised CSV format`, `Unrecognised PDF format`), a CSV of more than 20 000 lines, a PDF that cannot be read (scan, password) or does not add up, a mapped column missing, unknown profile, unknown, archived or non-transactional account.',
  })
  @ApiPayloadTooLargeResponse({ description: 'The file exceeds 5 MB.' })
  @ApiUnsupportedMediaTypeResponse({ description: 'Not a multipart body.' })
  @ApiForbiddenResponse({
    description: 'Personal access token without the `write` scope.',
  })
  async preview(@Req() request: FastifyRequest): Promise<ImportDetailDto> {
    const upload = await readMultipartUpload(request)
    const fields = plainToInstance(PreviewImportFieldsDto, upload.fields)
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
    return this.importsService.preview({
      accountId: fields.accountId,
      source: fields.source,
      profileId: fields.profileId,
      fileName: upload.file.fileName,
      buffer: upload.file.buffer,
      statement: fields.statement,
    })
  }

  // Session only, like the drop area it serves: nothing is written.
  @Post('identify')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @HttpCode(200)
  @ApiOperation({
    summary: 'Say what a PDF is and where it goes',
    description:
      'Reads the PDF on the server (nothing leaves it, nothing is written) and says what it is (#793): a CIC statement, with one entry per account it holds and the account each goes to (the one its number was imported into before, matched by a keyed hash, else the only bank account of its kind with no number yet), a payslip Capi reads, or `unknown` (a scan, a locked file, any other layout), never guessed.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: IdentifyBodyDto })
  @ApiOkResponse({ type: IdentifiedDocumentDto })
  @ApiBadRequestResponse({
    description:
      'Missing file, not a PDF, too many pages, or a statement that does not add up.',
  })
  @ApiPayloadTooLargeResponse({ description: 'The file exceeds 5 MB.' })
  @ApiUnsupportedMediaTypeResponse({ description: 'Not a multipart body.' })
  async identify(
    @Req() request: FastifyRequest,
  ): Promise<IdentifiedDocumentDto> {
    const upload = await readMultipartUpload(request)
    if (!upload.file) {
      throw new BadRequestException(`${IMPORT_FILE_FIELD} is required`)
    }
    return this.importsService.identify(upload.file.buffer)
  }

  @Post(':id/commit')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @TokenAccess('write')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Commit a previewed import',
    description:
      'Writes the new rows and the conflicts resolved as `import`, atomically. Unresolved conflicts are skipped. Rows stored by another import since the preview count as duplicates.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: CommitImportDto })
  @ApiOkResponse({ type: ImportDetailDto })
  @ApiBadRequestResponse({
    description:
      'Unknown row index, resolution of a non-conflict row, unknown category.',
  })
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'Already committed, or the preview is outdated.',
  })
  @ApiForbiddenResponse({
    description:
      'Personal access token without the `write` scope, or with `rowEdits`.',
  })
  commit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CommitImportDto,
    @Req() request: FastifyRequest,
  ): Promise<ImportDetailDto> {
    // As the transaction editor's own route, which no token opens (#1833).
    if (request.accessToken && dto.rowEdits) {
      throw new ForbiddenException('rowEdits is only for a signed-in session')
    }
    return this.importsService.commit(id, dto)
  }

  // Typing a line is session only: the MCP converts a statement to the
  // standard format instead.
  @Put(':id/lines/:lineNumber')
  @ApiOperation({
    summary: 'Type an unreadable line of a pending import',
    description:
      'Replaces a line the file’s format could not read (or a line typed before) with the values typed, then checks the whole preview again: dedupe, continuity, manual expenses, rules. The typed row may come out new, duplicate or conflict. Lines that were read cannot be changed. Nothing is written but the pending import (#433).',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(LINE_PARAM)
  @ApiBody({ type: FixImportLineDto })
  @ApiOkResponse({ type: ImportDetailDto })
  @ApiBadRequestResponse({
    description: 'Invalid values, or a line that was read.',
  })
  @ApiNotFoundResponse({ description: 'No such import or unreadable line.' })
  @ApiConflictResponse({
    description: 'Already committed, or the preview is outdated.',
  })
  fixLine(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineNumber', ParseIntPipe) lineNumber: number,
    @Body() dto: FixImportLineDto,
  ): Promise<ImportDetailDto> {
    return this.importsService.fixLine(id, lineNumber, dto)
  }

  @Delete(':id/lines/:lineNumber')
  @ApiOperation({
    summary: 'Put a typed line back as unreadable',
    description:
      'The line typed in the preview is left out of the import again, and the preview is checked again (#433).',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(LINE_PARAM)
  @ApiOkResponse({ type: ImportDetailDto })
  @ApiNotFoundResponse({ description: 'No such import or typed line.' })
  @ApiConflictResponse({
    description: 'Already committed, or the preview is outdated.',
  })
  unfixLine(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineNumber', ParseIntPipe) lineNumber: number,
  ): Promise<ImportDetailDto> {
    return this.importsService.unfixLine(id, lineNumber)
  }

  @Get()
  @ApiOperation({
    summary: 'Import history',
    description: 'Committed and pending imports, newest first.',
  })
  @ApiOkResponse({ type: [ImportSummaryDto] })
  list(): Promise<ImportSummaryDto[]> {
    return this.importsService.list()
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get an import',
    description: 'Includes the preview rows while the import is pending.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: ImportDetailDto })
  @ApiNotFoundResponse()
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ImportDetailDto> {
    return this.importsService.findOne(id)
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Discard or undo an import',
    description:
      'A pending import is discarded. A committed import is undone: it is deleted with every transaction it wrote.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: DeleteImportResultDto })
  @ApiNotFoundResponse()
  remove(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DeleteImportResultDto> {
    return this.importsService.remove(id)
  }
}
