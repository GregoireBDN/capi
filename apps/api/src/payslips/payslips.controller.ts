import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnsupportedMediaTypeResponse,
} from '@nestjs/swagger'
import type { FastifyRequest } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import {
  IMPORT_FILE_FIELD,
  readMultipartUpload,
} from '#/imports/upload/multipart'
import {
  CreatePayslipDto,
  ListPayslipsQueryDto,
  PayslipDto,
  PayslipInputDto,
  PayslipPdfReadingDto,
  PayslipPreviewDto,
  PayslipYearDto,
  ReadPayslipPdfBodyDto,
  UpdatePayslipDto,
} from './dto/payslip.dto'
import { PayslipsService } from './payslips.service'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

/**
 * Payslips (#791, epic #788). Tokens read them and may preview and create
 * one (the MCP, #794); changing, linking afterwards and deleting stay
 * session only.
 */
@ApiTags('Payslips')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('salary')
@Controller('payslips')
export class PayslipsController {
  constructor(private readonly payslips: PayslipsService) {}

  @Get()
  @ApiOperation({
    summary: 'A year’s payslips and totals',
    description:
      'Information only, never income: the salary counts through its bank row. Each unlinked payslip comes with the bank row of its net paid within 5 days, proposed.',
  })
  @ApiQuery({ type: ListPayslipsQueryDto })
  @ApiOkResponse({ type: PayslipYearDto })
  list(@Query() query: ListPayslipsQueryDto): Promise<PayslipYearDto> {
    return this.payslips.year(query.year)
  }

  @Post('preview')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @HttpCode(200)
  @TokenAccess('read')
  @ApiOperation({
    summary: 'Check a payslip before adding it',
    description:
      'Writes nothing: says whether this employer’s payslip for the month exists, what does not add up, and the bank row it would be linked to.',
  })
  @ApiBody({ type: PayslipInputDto })
  @ApiOkResponse({ type: PayslipPreviewDto })
  @ApiBadRequestResponse()
  preview(@Body() dto: PayslipInputDto): Promise<PayslipPreviewDto> {
    return this.payslips.preview(dto)
  }

  @Post('read')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  @HttpCode(200)
  @ApiOperation({
    summary: 'Read a payslip PDF',
    description:
      'Reads the PDF on the server (nothing leaves it, nothing is written) with the reader of its layout (#792), and previews the fields read. Session only. A layout no reader knows is a 400 `Unrecognised payslip format`: Claude fills that payslip in.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ReadPayslipPdfBodyDto })
  @ApiOkResponse({ type: PayslipPdfReadingDto })
  @ApiBadRequestResponse({
    description:
      'No file, not a PDF, a PDF that cannot be read (scan, password), an unknown layout, or a field missing from it.',
  })
  @ApiPayloadTooLargeResponse({ description: 'The file exceeds 5 MB.' })
  @ApiUnsupportedMediaTypeResponse({ description: 'Not a multipart body.' })
  async read(@Req() request: FastifyRequest): Promise<PayslipPdfReadingDto> {
    const upload = await readMultipartUpload(request)
    if (Object.keys(upload.fields).length > 0) {
      throw new BadRequestException('Only the file is expected')
    }
    if (!upload.file) {
      throw new BadRequestException(`${IMPORT_FILE_FIELD} is required`)
    }
    return this.payslips.readPdf(upload.file.buffer)
  }

  @Get(':id')
  @ApiOperation({ summary: 'A payslip' })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: PayslipDto })
  @ApiNotFoundResponse()
  get(@Param('id', ParseUUIDPipe) id: string): Promise<PayslipDto> {
    return this.payslips.get(id)
  }

  @Post()
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Add a payslip',
    description:
      'After its preview. `transactionId` links the salary bank row the preview proposed.',
  })
  @ApiBody({ type: CreatePayslipDto })
  @ApiCreatedResponse({ type: PayslipDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse({ description: 'The transaction to link is unknown.' })
  @ApiConflictResponse({
    description: 'This employer’s month already has one.',
  })
  create(@Body() dto: CreatePayslipDto): Promise<PayslipDto> {
    return this.payslips.create(dto)
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Change a payslip, link or unlink its bank row',
    description:
      'A new net paid that no longer matches the linked row unlinks it.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: UpdatePayslipDto })
  @ApiOkResponse({ type: PayslipDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'This employer’s month already has one.',
  })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePayslipDto,
  ): Promise<PayslipDto> {
    return this.payslips.update(id, dto)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a payslip' })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.payslips.remove(id)
  }
}
