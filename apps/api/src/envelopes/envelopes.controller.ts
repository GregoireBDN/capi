import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { TokenAccess, JwtGuard } from '#/auth'
import {
  AccountEnvelopesDto,
  ApplySplitDto,
  AttachTransactionDto,
  CreateEnvelopeDto,
  EnvelopeDetailDto,
  LinkLinePaymentDto,
  EnvelopeSummaryDto,
  EnvelopeMonthDto,
  EnvelopeMonthQueryDto,
  EnvelopeOffersDto,
  ListEnvelopesQueryDto,
  MoveEnvelopeMoneyDto,
  SetEstimateDto,
  SetSplitKeyDto,
  TopUpEnvelopeDto,
  UpdateEnvelopeDto,
} from './dto/envelope.dto'
import { EnvelopesService } from './envelopes.service'
import { LinePaymentsService } from './line-payments.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const
const TRANSACTION_PARAM = {
  name: 'transactionId',
  type: String,
  format: 'uuid',
} as const

/**
 * Envelopes (#429, ADR 0008). Tokens and the MCP read them. A `write` token
 * may only create one, add to one from « libre » (#518, the MCP's
 * `create_envelope` and `add_to_envelope`) and attach an expense or a
 * transfer out to one (#537, `add_to_envelope` with `transaction`); every
 * other write (change, delete, moves out of an envelope, detaching, splits,
 * keys) is session only.
 */
@ApiTags('Envelopes')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('envelopes')
@Controller()
export class EnvelopesController {
  constructor(
    private readonly envelopes: EnvelopesService,
    private readonly payments: LinePaymentsService,
  ) {}

  @Get('envelopes')
  @ApiOperation({
    summary: 'Envelopes with what they hold per account and their plan',
    description:
      'Money set aside for a goal: never a transaction, so net worth and statistics are untouched. Each envelope comes with its total, what it paid, its amount per account and the monthly amount needed to reach its target by its due date.',
  })
  @ApiQuery({ type: ListEnvelopesQueryDto })
  @ApiOkResponse({ type: [EnvelopeSummaryDto] })
  list(@Query() query: ListEnvelopesQueryDto): Promise<EnvelopeSummaryDto[]> {
    return this.envelopes.list({ includeArchived: query.includeArchived })
  }

  @Get('envelopes/offers')
  @ApiOperation({
    summary: 'Savings to split, transfers and expenses to attach',
    description:
      'Nothing is attached without the owner: each offer is confirmed, or answered « Non » (`POST /envelopes/offers/:transactionId/dismiss`).',
  })
  @ApiOkResponse({ type: EnvelopeOffersDto })
  offers(): Promise<EnvelopeOffersDto> {
    return this.envelopes.offers()
  }

  @Get('envelopes/month')
  @ApiOperation({
    summary: 'What envelopes paid in a month, per category',
    description:
      'Each envelope that paid an expense booked in the month: paid, put aside, what is left, and per category (what it adds to the month’s budget).',
  })
  @ApiQuery({ type: EnvelopeMonthQueryDto })
  @ApiOkResponse({ type: EnvelopeMonthDto })
  month(@Query() query: EnvelopeMonthQueryDto): Promise<EnvelopeMonthDto> {
    return this.envelopes.month(query.month)
  }

  @Get('envelopes/:id')
  @ApiOperation({
    summary: 'An envelope with its history and movements',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: EnvelopeDetailDto })
  @ApiNotFoundResponse()
  detail(@Param('id', ParseUUIDPipe) id: string): Promise<EnvelopeDetailDto> {
    return this.envelopes.detail(id)
  }

  @Post('envelopes')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Create an envelope',
    description:
      '`start` takes an amount per account from its « libre »; the money does not move.',
  })
  @ApiBody({ type: CreateEnvelopeDto })
  @ApiCreatedResponse({ type: EnvelopeSummaryDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, unknown or non-expense category, unknown account, or more than « libre ».',
  })
  async create(@Body() dto: CreateEnvelopeDto): Promise<EnvelopeSummaryDto> {
    return this.envelopes.detail(await this.envelopes.create(dto))
  }

  @Patch('envelopes/:id')
  @ApiOperation({
    summary: 'Change, archive or restore an envelope',
    description:
      'Omitted fields keep their value; `categoryIds` replaces them.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: UpdateEnvelopeDto })
  @ApiOkResponse({ type: EnvelopeSummaryDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEnvelopeDto,
  ): Promise<EnvelopeSummaryDto> {
    await this.envelopes.update(id, dto)
    return this.envelopes.detail(id)
  }

  @Put('envelopes/:id/estimate')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Set an envelope’s estimate, line by line',
    description:
      'Replaces its lines (in order) and its margin (#940). While it has lines, its target is their sum plus the margin; with none, the target stays as it was. Open to `write` tokens (the MCP’s `set_envelope_estimate`): it changes a plan, never money.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: SetEstimateDto })
  @ApiOkResponse({ type: EnvelopeDetailDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  async setEstimate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetEstimateDto,
  ): Promise<EnvelopeDetailDto> {
    await this.envelopes.setEstimate(id, dto)
    return this.envelopes.detail(id)
  }

  @Delete('envelopes/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete an envelope',
    description: 'Its money goes back to « libre »; balances do not change.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.envelopes.remove(id)
  }

  @Post('envelopes/moves')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Move money between envelopes and « libre » on one account',
    description:
      'The balance does not change. Never more than the envelope (or « libre ») holds there.',
  })
  @ApiBody({ type: MoveEnvelopeMoneyDto })
  @ApiOkResponse({ type: AccountEnvelopesDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  async move(@Body() dto: MoveEnvelopeMoneyDto): Promise<AccountEnvelopesDto> {
    await this.envelopes.move(dto)
    return this.envelopes.forAccount(dto.accountId)
  }

  @Post('envelopes/:id/top-up')
  @HttpCode(200)
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Add money to an envelope from an account’s « libre »',
    description:
      'A move from « libre » into the envelope on one account (#518): the balance does not change, never more than « libre ». Open to `write` tokens; taking money out of an envelope stays session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: TopUpEnvelopeDto })
  @ApiOkResponse({ type: AccountEnvelopesDto })
  @ApiBadRequestResponse({
    description: 'Invalid body, archived envelope, or more than « libre ».',
  })
  @ApiNotFoundResponse({ description: 'Unknown envelope or account.' })
  async topUp(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TopUpEnvelopeDto,
  ): Promise<AccountEnvelopesDto> {
    await this.envelopes.topUp(id, dto)
    return this.envelopes.forAccount(dto.accountId)
  }

  @Post('envelopes/:id/transactions')
  @HttpCode(200)
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Attach an expense or a transfer out to an envelope',
    description:
      'An expense keeps its category and counts once in the month; the envelope pays it (or `amountCents` of it) and adds that to the month’s budget. A transfer out carries the envelope’s money (or `amountCents` of it) to its other account. Balances, statistics and net worth do not change. Open to `write` tokens (#537); detaching stays session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: AttachTransactionDto })
  @ApiOkResponse({ type: EnvelopeDetailDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Already attached to an envelope.' })
  async attach(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttachTransactionDto,
  ): Promise<EnvelopeDetailDto> {
    await this.envelopes.attach(id, dto)
    return this.envelopes.detail(id)
  }

  @Delete('envelopes/:id/transactions/:transactionId')
  @ApiOperation({
    summary: 'Detach an expense, a transfer or a saving split',
  })
  @ApiParam(ID_PARAM)
  @ApiParam(TRANSACTION_PARAM)
  @ApiOkResponse({ type: EnvelopeDetailDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'The envelope would fall below zero on an account.',
  })
  async detach(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<EnvelopeDetailDto> {
    await this.envelopes.detach(id, transactionId)
    return this.envelopes.detail(id)
  }

  @Put('envelopes/:id/payments')
  @ApiOperation({
    summary: 'Mark an expense as paid for an estimate line',
    description:
      'The line shows the owner’s part of the expense as paid, even when the envelope’s money did not pay it; an expense pays one line (it moves from another). Balances, budgets and statistics do not change.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: LinkLinePaymentDto })
  @ApiOkResponse({ type: EnvelopeDetailDto })
  @ApiBadRequestResponse({ description: 'Not an expense.' })
  @ApiNotFoundResponse()
  async linkPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkLinePaymentDto,
  ): Promise<EnvelopeDetailDto> {
    await this.payments.link(id, dto)
    return this.envelopes.detail(id)
  }

  @Delete('envelopes/:id/payments/:transactionId')
  @ApiOperation({ summary: 'Unmark an expense paid for an estimate line' })
  @ApiParam(ID_PARAM)
  @ApiParam(TRANSACTION_PARAM)
  @ApiOkResponse({ type: EnvelopeDetailDto })
  @ApiNotFoundResponse()
  async unlinkPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<EnvelopeDetailDto> {
    await this.payments.unlink(id, transactionId)
    return this.envelopes.detail(id)
  }

  @Post('envelopes/splits/:transactionId')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Split a saving between envelopes',
    description:
      'The shares given, else the account’s key (rounded down to the cent, the rest « libre »).',
  })
  @ApiParam(TRANSACTION_PARAM)
  @ApiBody({ type: ApplySplitDto })
  @ApiOkResponse({ type: AccountEnvelopesDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'Already split.' })
  async applySplit(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body() dto: ApplySplitDto,
  ): Promise<AccountEnvelopesDto> {
    const accountId = await this.envelopes.applySplit(transactionId, dto)
    return this.envelopes.forAccount(accountId)
  }

  @Post('envelopes/offers/:transactionId/dismiss')
  @HttpCode(204)
  @ApiOperation({ summary: '« Non » to the envelope offers on a transaction' })
  @ApiParam(TRANSACTION_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  async dismiss(
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<void> {
    await this.envelopes.dismissOffer(transactionId)
  }

  @Get('accounts/:id/envelopes')
  @ApiOperation({
    summary: 'An account split between its envelopes and « libre »',
    description:
      '« Libre » is the balance minus the envelopes; `shortfallCents` is what is missing when the balance falls under them (never reduced automatically). With the account’s split key.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: AccountEnvelopesDto })
  @ApiNotFoundResponse()
  forAccount(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AccountEnvelopesDto> {
    return this.envelopes.forAccount(id)
  }

  @Put('accounts/:id/envelope-key')
  @ApiOperation({
    summary: 'Set an account’s split key',
    description:
      'Each envelope’s share of the new savings arriving on the account, in basis points; at most 10 000 in all, the rest is « libre ». Applied as offers the owner confirms.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: SetSplitKeyDto })
  @ApiOkResponse({ type: AccountEnvelopesDto })
  @ApiBadRequestResponse()
  @ApiNotFoundResponse()
  async setSplitKey(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetSplitKeyDto,
  ): Promise<AccountEnvelopesDto> {
    await this.envelopes.setSplitKey(id, dto)
    return this.envelopes.forAccount(id)
  }
}
