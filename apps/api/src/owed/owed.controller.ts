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
  Query,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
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
import { TransactionDto, TransactionsService } from '#/transactions'
import {
  ContactDto,
  ContactOwedDto,
  ContactsQueryDto,
  CreateContactDto,
  CreateDebtDto,
  CreateOffsetDto,
  CreateSharesDto,
  ForgiveReceivableDto,
  LinkRepaymentDto,
  LinkRepaymentResultDto,
  OffsetDto,
  OffsetProposalDto,
  OwedSummaryDto,
  ReceivableDto,
  RepaymentOptionsQueryDto,
  RepaymentSuggestionDto,
  UpdateContactDto,
  UpdateReceivableDto,
} from './dto/owed.dto'
import { RepaymentOptionsDto } from './dto/repayment-options.dto'
import { LinkAdvanceDto, LinkAdvanceResultDto } from './dto/advance.dto'
import { PayAheadOptionsDto } from './dto/expected.dto'
import { PayAheadService } from './pay-ahead.service'
import { OwedService } from './owed.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

@ApiTags('Contacts')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('contacts')
export class ContactsController {
  constructor(
    private readonly owed: OwedService,
    private readonly autoPayAhead: PayAheadService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Contacts',
    description:
      'The people the owner shares expenses with (#359), by name, with what is open both ways. Archived ones only with `archived=true`.',
  })
  @ApiQuery({ type: ContactsQueryDto })
  @ApiOkResponse({ type: [ContactDto] })
  list(@Query() query: ContactsQueryDto): Promise<ContactDto[]> {
    return this.owed.listContacts(query.archived ?? false)
  }

  @Post()
  @ApiOperation({
    summary: 'Add a contact',
    description: 'Session only (contact settings).',
  })
  @ApiBody({ type: CreateContactDto })
  @ApiOkResponse({ type: ContactDto })
  @ApiConflictResponse({ description: 'A contact already has this name.' })
  create(@Body() dto: CreateContactDto): Promise<ContactDto> {
    return this.owed.createContact(dto)
  }

  @Get(':id/owed')
  @ApiOperation({
    summary: 'A contact’s page',
    description:
      'Totals, open items and history both ways (« Il vous doit », « Vous lui devez »), the offsets made with them and the one to propose (#484), this month’s expected repayments and the recurring items shared with them.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: ContactOwedDto })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  contactOwed(@Param('id', ParseUUIDPipe) id: string): Promise<ContactOwedDto> {
    return this.owed.contactOwed(id)
  }

  @Get(':id/pay-ahead')
  @ApiOperation({
    summary: 'What can be paid ahead',
    description:
      '« Régler d’avance » on a contact’s page (#1070): their shared charges not booked yet, this month and next, and their recent money in linked to nothing (label matching their bank words) to link with `POST /receivables/advances`.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: PayAheadOptionsDto })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  payAhead(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PayAheadOptionsDto> {
    return this.owed.expectedRepayments.payAheadOptions(id)
  }

  @Get(':id/offset')
  @ApiOperation({
    summary: 'The offset to propose',
    description:
      '« Compenser » (#484): what they owe the owner against what he owes them, the smaller settled on each side, oldest items first. `amountCents` is 0 when one side is empty.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: OffsetProposalDto })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  offsetProposal(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OffsetProposalDto> {
    return this.owed.offsetProposal(id)
  }

  @Post(':id/offset')
  @ApiOperation({
    summary: 'Offset what is owed both ways',
    description:
      '« Compenser » (#484): settles the same amount on each side as repayments without a transfer, tied together (undone as one). The items ticked, or the proposal. Neither income nor spending: no statistic moves. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: CreateOffsetDto })
  @ApiOkResponse({ type: OffsetDto })
  @ApiBadRequestResponse({
    description:
      'Nothing to offset, two different amounts, another contact’s item, or past what is left.',
  })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  createOffset(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateOffsetDto,
  ): Promise<OffsetDto> {
    return this.owed.createOffset(id, dto)
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Edit a contact',
    description:
      'Name, bank words, usual repayment day, « Toujours compenser », « Toujours régler d’avance » (links their recent money in at once), archive. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: UpdateContactDto })
  @ApiOkResponse({ type: ContactDto })
  @ApiConflictResponse({ description: 'A contact already has this name.' })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactDto,
  ): Promise<ContactDto> {
    const contact = await this.owed.updateContact(id, dto)
    // « Toujours régler d'avance » turned on: their recent money in at once.
    if (dto.alwaysPayAhead) await this.autoPayAhead.run(new Date(), [id])
    return contact
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete a contact',
    description: 'Only one never used; archive the others. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiConflictResponse({ description: 'The contact has a history.' })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.owed.deleteContact(id)
  }
}

@ApiTags('Owed')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('owed')
export class OwedController {
  constructor(private readonly owed: OwedService) {}

  @Get()
  @ApiOperation({
    summary: 'Money owed, both ways',
    description:
      '« Dépenses partagées »: « On me doit » and « Je dois » as two lists, one row per person (the oldest open item’s age, the net position both ways), the people all settled apart, this month’s repayments expected from shared recurring items, and the offsets to propose (#484). Outside the net worth.',
  })
  @ApiOkResponse({ type: OwedSummaryDto })
  summary(): Promise<OwedSummaryDto> {
    return this.owed.summary()
  }
}

@ApiTags('Owed')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller('receivables')
export class ReceivablesController {
  constructor(
    private readonly owed: OwedService,
    private readonly transactions: TransactionsService,
  ) {}

  @Post()
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Share an expense',
    description:
      'Says who owes what on an expense the owner paid (`owed_to_me`): a person by id or by name (created when new). The owner’s spending is then his part, on the day of the expense. Open to write tokens (MCP `share_expense`).',
  })
  @ApiBody({ type: CreateSharesDto })
  @ApiOkResponse({ type: TransactionDto })
  @ApiBadRequestResponse({
    description:
      'Not an expense paid from an account, a split expense without `splitId`, or shares above the expense.',
  })
  @ApiConflictResponse({
    description: 'One of the people already has a share of it.',
  })
  @ApiNotFoundResponse({ description: 'Unknown transaction or contact.' })
  async create(@Body() dto: CreateSharesDto): Promise<TransactionDto> {
    await this.owed.createShares(dto)
    return this.transactions.findOne(dto.transactionId)
  }

  @Post('debts')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Note an expense someone paid for the owner',
    description:
      '« Quelqu’un a payé pour moi »: a manual expense without an account holding the owner’s part (his spending, in its category, on its day) and what he owes the contact (`i_owe`), the bill kept beside. Open to write tokens.',
  })
  @ApiBody({ type: CreateDebtDto })
  @ApiOkResponse({ type: TransactionDto })
  @ApiBadRequestResponse({
    description:
      'A part above the bill, a category that is not an expense, or a day in the future.',
  })
  async createDebt(@Body() dto: CreateDebtDto): Promise<TransactionDto> {
    return this.transactions.findOne(await this.owed.createDebt(dto))
  }

  @Get('suggestions')
  @ApiOperation({
    summary: 'Repayments to confirm',
    description:
      'Review queue (« Remboursement de Camille ? »): recent transfers not linked yet whose label matches a contact’s bank words and whose amount is exactly some of their open items.',
  })
  @ApiOkResponse({ type: [RepaymentSuggestionDto] })
  suggestions(): Promise<RepaymentSuggestionDto[]> {
    return this.owed.repaymentSuggestions()
  }

  @Get('repayment-options')
  @ApiOperation({
    summary: 'What a transfer can repay',
    description:
      'For « C’est un remboursement › » (money in) or « Je rembourse … › » (money out): the people with something open that way, one person’s open items oldest first, and the suggestion to tick.',
  })
  @ApiQuery({ type: RepaymentOptionsQueryDto })
  @ApiOkResponse({ type: RepaymentOptionsDto })
  @ApiBadRequestResponse({
    description: 'An expense paid by a contact, or a split without `splitId`.',
  })
  @ApiNotFoundResponse({ description: 'Unknown transaction.' })
  options(
    @Query() query: RepaymentOptionsQueryDto,
  ): Promise<RepaymentOptionsDto> {
    return this.owed.repaymentOptions(query.transactionId, {
      contactId: query.contactId,
      splitId: query.splitId,
    })
  }

  @Post('payments')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Link a repayment',
    description:
      'Links a transfer (or « Réglé autrement » without one) to one or several items, partly or in full: the linked part is neither income nor spending, the rest of the transfer stays in its category. Never past the transfer nor past what is left on an item. Open to write tokens (MCP `link_repayment`).',
  })
  @ApiBody({ type: LinkRepaymentDto })
  @ApiOkResponse({ type: LinkRepaymentResultDto })
  @ApiBadRequestResponse({
    description:
      'Past the transfer or an item, an item let go, the wrong direction, or a day in the future.',
  })
  @ApiNotFoundResponse({ description: 'Unknown transaction.' })
  link(@Body() dto: LinkRepaymentDto): Promise<LinkRepaymentResultDto> {
    return this.owed.linkRepayment(dto)
  }

  @Post('advances')
  @ApiOperation({
    summary: 'Pay shared charges ahead',
    description:
      '« Réglé d’avance » (#1038): links money in (or « Réglé autrement ») to a person’s shared charges not booked yet, this month or later. The linked part is neither income nor spending; each part becomes the charge’s repayment once it is booked. Never past the transfer nor past their share. Session only.',
  })
  @ApiBody({ type: LinkAdvanceDto })
  @ApiOkResponse({ type: LinkAdvanceResultDto })
  @ApiBadRequestResponse({
    description:
      'Past the transfer or a share, money out, a past month, no such charge expected, or several people.',
  })
  @ApiConflictResponse({
    description: 'The charge is booked: link the repayment to it instead.',
  })
  @ApiNotFoundResponse({ description: 'Unknown transaction.' })
  linkAdvance(@Body() dto: LinkAdvanceDto): Promise<LinkAdvanceResultDto> {
    return this.owed.expectedRepayments.linkAdvance(dto)
  }

  @Delete('advances/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Unlink an advance',
    description:
      'An advance not used by its charge yet: the transfer counts as before. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown advance.' })
  async unlinkAdvance(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.owed.expectedRepayments.deleteAdvance(id)
  }

  @Delete('offsets/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Undo an offset',
    description:
      '« Annuler la compensation » (#484): both sides’ repayments go together. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown offset.' })
  async undoOffset(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.owed.deleteOffset(id)
  }

  @Delete('payments/:id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Unlink a repayment',
    description: 'Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown payment.' })
  @ApiConflictResponse({
    description: 'One side of an offset: undo the offset instead.',
  })
  async unlink(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.owed.deletePayment(id)
  }

  @Get(':id')
  @ApiOperation({ summary: 'One item' })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: ReceivableDto })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ReceivableDto> {
    return this.owed.findReceivable(id)
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Edit an item',
    description:
      'Its amount (never below what was repaid; for « Je dois », the owner’s part of the expense) or note. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: UpdateReceivableDto })
  @ApiOkResponse({ type: ReceivableDto })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReceivableDto,
  ): Promise<ReceivableDto> {
    await this.owed.updateReceivable(id, dto)
    return this.owed.findReceivable(id)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete an item',
    description:
      'A share goes, its expense stays; what the owner owes goes with its expense « Quelqu’un a payé pour moi ». Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  @ApiConflictResponse({
    description:
      'Already repaid, even partly, or let go (#438): unlink its repayments, or claim it again, first.',
  })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.owed.deleteReceivable(id)
  }

  @Post(':id/forgive')
  @TokenAccess('write')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Let a debt go',
    description:
      '« Je ne me fais pas rembourser » (or « … ne veut pas être remboursé »): what was not repaid comes back into (or, for `i_owe`, leaves) the owner’s spending. Reversible in the app (claiming it again stays session only). Open to write tokens (#597): `forgive_debt`, re-approved by the owner each time.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: ForgiveReceivableDto })
  @ApiOkResponse({ type: ReceivableDto })
  @ApiBadRequestResponse({ description: 'Already repaid.' })
  @ApiConflictResponse({ description: 'Already let go.' })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async forgive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ForgiveReceivableDto,
  ): Promise<ReceivableDto> {
    await this.owed.forgive(id, dto)
    return this.owed.findReceivable(id)
  }

  @Delete(':id/forgive')
  @ApiOperation({
    summary: 'Claim a debt again',
    description: '« Réclamer à nouveau ». Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: ReceivableDto })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async unforgive(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceivableDto> {
    await this.owed.unforgive(id)
    return this.owed.findReceivable(id)
  }
}
