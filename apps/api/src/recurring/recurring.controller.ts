import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
  ApiNoContentResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import type { FastifyRequest } from 'fastify'
import { TokenAccess, JwtGuard } from '#/auth'
import { parisToday } from '#/common/calendar'
import {
  ChangePlanDto,
  ConfirmRecurringItemsDto,
  CreateRecurringItemDto,
  DeclarePrepaidDto,
  FollowTransactionDto,
  FollowTransactionResultDto,
  PrepaidDeclarationDto,
  RecurringConfirmResultDto,
  RecurringDetectResultDto,
  RecurringItemDto,
  RecurringListQueryDto,
  RecurringSummaryDto,
  UpdateRecurringItemDto,
} from './dto/recurring.dto'
import {
  AttachChargesDto,
  AttachChargesResultDto,
  DetachChargesDto,
  UnfollowedExpenseDto,
} from './dto/series-charges.dto'
import { YearAheadDto } from './dto/year-ahead.dto'
import { RecurringService } from './recurring.service'
import { yearAheadOf } from './year-ahead'

@ApiTags('Recurring')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('subscriptions')
@Controller('recurring')
export class RecurringController {
  constructor(private readonly recurringService: RecurringService) {}

  @Post('detect')
  @TokenAccess('write')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Detect recurring transactions',
    description:
      'Runs the detector over every transaction (transfers and one-offs ignored). New active series become suggestions; confirmed and dismissed items keep their status and user fields, only their stats are refreshed. Dismissed items are never suggested again. Idempotent.',
  })
  @ApiOkResponse({ type: RecurringDetectResultDto })
  detect(): Promise<RecurringDetectResultDto> {
    return this.recurringService.detect()
  }

  @Get()
  @ApiOperation({
    summary: 'Recurring items with their stats',
    description:
      'Stats are computed from the transactions: typical and latest amounts, monthly-equivalent and yearly costs, next expected date, price change, active or not, latest occurrences.',
  })
  // Explicit: the spec is generated without decorator metadata (tsx), so
  // Swagger cannot infer the query DTO from the parameter type.
  @ApiQuery({ type: RecurringListQueryDto })
  @ApiOkResponse({ type: [RecurringItemDto] })
  @ApiBadRequestResponse({ description: 'Invalid status.' })
  async list(
    @Query() query: RecurringListQueryDto,
  ): Promise<RecurringItemDto[]> {
    // Needs the user's key, so a migration cannot do it (#1832).
    await this.recurringService.splitMerged()
    return this.recurringService.list(query.status)
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Monthly and yearly recurring costs',
    description:
      'Confirmed, active items only: debits (fixed costs, the others, subscriptions) and credits. Yearly = sum of the yearly costs; monthly = yearly / 12.',
  })
  @ApiOkResponse({ type: RecurringSummaryDto })
  summary(): Promise<RecurringSummaryDto> {
    return this.recurringService.summary()
  }

  @Get('year-ahead')
  @ApiOperation({
    summary: 'The prepaid renewals of the 12 months after the current one',
    description:
      '« L’année qui vient » (#1250) for clients that cannot run the shared rule themselves (the MCP server, #1571): every renewal of the confirmed, active prepaid debits, per month, with the year’s total. Computed by `yearAhead` of `@capi/shared`, the rule the web and the phone app run on `GET /recurring`: never a second rule.',
  })
  @ApiOkResponse({ type: YearAheadDto })
  async yearAhead(): Promise<YearAheadDto> {
    const today = parisToday()
    const items = await this.recurringService.list('confirmed', today)
    return yearAheadOf(items, today)
  }

  @Get('unfollowed')
  @ApiOperation({
    summary: 'Subscription expenses Capi does not follow',
    description:
      'Expenses whose series has no recurring item, charged in the last 45 days and coming back (twice at the same price a month apart, or looking like a followed subscription), whatever their category (#784, #1772): the latest charge of each, newest first, offered on the page with ✓ (`POST /recurring/follow`) and ✕ (`cadence: null`).',
  })
  @ApiOkResponse({ type: [UnfollowedExpenseDto] })
  unfollowed(): Promise<UnfollowedExpenseDto[]> {
    return this.recurringService.unfollowed()
  }

  @Post('confirm')
  @TokenAccess('write')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirm several items',
    description: 'Unknown ids and already confirmed items are ignored.',
  })
  @ApiBody({ type: ConfirmRecurringItemsDto })
  @ApiOkResponse({ type: RecurringConfirmResultDto })
  @ApiBadRequestResponse({ description: 'Invalid ids.' })
  confirm(
    @Body() dto: ConfirmRecurringItemsDto,
  ): Promise<RecurringConfirmResultDto> {
    return this.recurringService.confirm(dto.ids)
  }

  @Post('prepaid')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Declare a prepaid subscription',
    description:
      'Makes an expense the upfront payment of a subscription paid for `termMonths` (#314): the recurring item of its account and merchant becomes, or is created as, a confirmed prepaid item. Its monthly cost is the payment ÷ the term, its renewal the payment date + the term; later charges of the merchant around the renewal date are linked to it. Session only.',
  })
  @ApiBody({ type: DeclarePrepaidDto })
  @ApiOkResponse({ type: PrepaidDeclarationDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, a transaction that is not an expense, or a label without a merchant.',
  })
  @ApiNotFoundResponse({ description: 'Unknown transaction.' })
  @ApiConflictResponse({
    description: 'The transaction already pays a prepaid subscription.',
  })
  async declarePrepaid(
    @Body() dto: DeclarePrepaidDto,
  ): Promise<PrepaidDeclarationDto> {
    return this.withItem(await this.recurringService.declarePrepaid(dto))
  }

  @Post('follow')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Follow an expense as a recurring charge',
    description:
      'The series of an expense (its account and merchant) becomes, or is created as, a confirmed item of `cadence` (#784), even from a single charge; its next charges are expected and created ahead like any confirmed item. `cadence: null` dismisses the series. Session only.',
  })
  @ApiBody({ type: FollowTransactionDto })
  @ApiOkResponse({ type: FollowTransactionResultDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, a transaction that is not an expense of an account, or a label without a merchant.',
  })
  @ApiNotFoundResponse({ description: 'Unknown transaction.' })
  @ApiConflictResponse({
    description: 'The transaction or its series is a prepaid subscription.',
  })
  async follow(
    @Body() dto: FollowTransactionDto,
  ): Promise<FollowTransactionResultDto> {
    return this.withItem(await this.recurringService.followTransaction(dto))
  }

  @Post()
  @HttpCode(201)
  @ApiOperation({
    summary: 'Add a subscription by hand',
    description:
      "A confirmed monthly or weekly debit before its first charge (#914): named and priced by the owner, charged to a bank account from `startsOn`, lowered by `creditCents` (credit left with the provider) until it is used up. Its charges are created ahead like any confirmed item's; the import recognises its first bank row by amount and the item then takes that row's merchant. Share it with `PUT /recurring/:id/share`. Session only.",
  })
  @ApiBody({ type: CreateRecurringItemDto })
  @ApiOkResponse({ type: RecurringItemDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, unknown category, an account that is not an open bank account fed by imports, or `startsOn` more than a year back or ahead.',
  })
  @ApiNotFoundResponse({ description: 'Unknown account.' })
  @ApiConflictResponse({
    description:
      'The account already has an item of that merchant: change its plan instead.',
  })
  async create(@Body() dto: CreateRecurringItemDto): Promise<RecurringItemDto> {
    return this.recurringService.findOne(
      await this.recurringService.create(dto),
    )
  }

  @Post(':id/plan')
  @HttpCode(200)
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Change plan',
    description:
      "« Changer d'offre » (#914): the subscription takes a new price and cadence from `startsOn`, with the credit carried over from the old plan, used up by the first charges. Confirmed and reactivated; a prepaid item stops being prepaid. Its account, merchant, share and history are kept. Open to write tokens (MCP `review_subscriptions`, #930) for an item neither cancelled nor prepaid.",
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: ChangePlanDto })
  @ApiOkResponse({ type: RecurringItemDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, a credit (money in), or `startsOn` more than a year back or ahead.',
  })
  @ApiForbiddenResponse({
    description:
      'Access token on a cancelled or prepaid item: reactivating it and ending its term stay in the app.',
  })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async changePlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangePlanDto,
    @Req() req: FastifyRequest,
  ): Promise<RecurringItemDto> {
    await this.recurringService.changePlan(
      id,
      dto,
      undefined,
      req.accessToken !== undefined,
    )
    return this.recurringService.findOne(id)
  }

  @Post(':id/charges')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Join charges to a subscription',
    description:
      "« C'est … » (#938): bank expenses of the item's account whose label lost its merchant become charges of its series; an expected charge (« Prévu ») of the item within 5 days of one is replaced by it. Confirmed, not prepaid items only. Session only.",
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: AttachChargesDto })
  @ApiOkResponse({ type: AttachChargesResultDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, an item not followed each period, or a row that is not a bank expense of its account.',
  })
  @ApiNotFoundResponse({ description: 'Unknown item or transaction.' })
  @ApiConflictResponse({ description: 'A row already has a subscription.' })
  async attachCharges(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttachChargesDto,
  ): Promise<AttachChargesResultDto> {
    const absorbed = await this.recurringService.attachCharges(id, dto)
    return { item: await this.recurringService.findOne(id), absorbed }
  }

  @Post(':id/charges/detach')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Take charges out of a subscription',
    description:
      'Undoes `POST :id/charges`: the rows leave the series and the expected charges they replaced (`restore`) are created again. Session only.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: DetachChargesDto })
  @ApiOkResponse({ type: RecurringItemDto })
  @ApiBadRequestResponse({ description: 'Invalid body.' })
  @ApiNotFoundResponse({
    description: 'Unknown item, or a row not joined to it.',
  })
  async detachCharges(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DetachChargesDto,
  ): Promise<RecurringItemDto> {
    await this.recurringService.detachCharges(id, dto)
    return this.recurringService.findOne(id)
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Remove an item (undo)',
    description:
      'Undoes what created the item: a prepaid declaration (its payments are unlinked) or a follow by hand (#938: its expected charges go with it). Session only.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiConflictResponse({
    description:
      'An item shared, noted, given a credit or a cancellation proof since, or whose expected charges carry what is owed, an envelope movement or a note.',
  })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.recurringService.remove(id)
  }

  @Patch(':id')
  @TokenAccess('write')
  @ApiOperation({
    summary: 'Edit a recurring item',
    description:
      'Confirm or dismiss it, rename it, change its category, fixed-cost flag, cadence or notes, cancel it from a date (`endedOn`, confirmed items only) or reactivate it (`endedOn: null`), set or clear its prepaid term (`termMonths`), keep its coming renewal (`keepRenewal`). Omitted fields are kept.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: UpdateRecurringItemDto })
  @ApiOkResponse({ type: RecurringItemDto })
  @ApiBadRequestResponse({
    description:
      'Invalid body, unknown category, `endedOn` on an item that is not confirmed, `keepRenewal` on an item that is not prepaid, or a term on a credit or an item without a debit.',
  })
  @ApiForbiddenResponse({
    description:
      'Access token with `endedOn: null`, `termMonths` or `keepRenewal`: reactivating, the prepaid term and renewals stay in the app (session only). Cancelling (`endedOn` a date) is open to write tokens (#597): `cancel_subscription`, re-approved by the owner each time.',
  })
  @ApiNotFoundResponse({ description: 'Unknown item.' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRecurringItemDto,
    @Req() req: FastifyRequest,
  ): Promise<RecurringItemDto> {
    // The route is open to write tokens; a token may cancel from a date
    // (#597, `cancel_subscription`), reactivating stays the owner's, in the app.
    if (req.accessToken && dto.endedOn === null) {
      throw new ForbiddenException(
        'Reactivating a recurring item needs a session',
      )
    }
    if (
      req.accessToken &&
      (dto.termMonths !== undefined || dto.keepRenewal !== undefined)
    ) {
      throw new ForbiddenException(
        'The prepaid term and renewals of a recurring item need a session',
      )
    }
    await this.recurringService.update(id, dto)
    return this.recurringService.findOne(id)
  }

  /** The item a declaration or a follow wrote, as the API shows it. */
  private async withItem({
    itemId,
    previousStatus,
  }: {
    itemId: string
    previousStatus: PrepaidDeclarationDto['previousStatus']
  }): Promise<PrepaidDeclarationDto> {
    return { item: await this.recurringService.findOne(itemId), previousStatus }
  }
}
