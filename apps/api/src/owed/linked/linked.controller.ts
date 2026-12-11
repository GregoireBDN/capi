import { RequiresModule } from '#/database/request-scope/requires-module.decorator'
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTooManyRequestsResponse,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import '#/auth/request-user'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { ReceivableDto } from '../dto/owed.dto'
import { OwedService } from '../owed.service'
import {
  AcceptLinkDto,
  AskLinkDto,
  ContactLinkInfoDto,
  DeclineLinkDto,
  DisputeClaimDto,
  DisputePendingDto,
  ExpenseGuessDto,
  LinkPendingDto,
  PendingClaimRefDto,
  SharedTitleDto,
} from './linked.dto'
import { LinkedService } from './linked.service'
import { RepaymentRequestStatusDto } from './repayment-requests.dto'
import { RepaymentRequestsService } from './repayment-requests.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

/**
 * A contact linked to a Capi user (#561): asking, accepting, unlinking, and
 * answering what the other noted. Every write is session only.
 */
@ApiTags('Owed')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@UseGuards(JwtGuard)
@RequiresModule('shared-expenses')
@Controller()
export class LinkedController {
  constructor(
    private readonly linked: LinkedService,
    private readonly owed: OwedService,
    private readonly requests: RepaymentRequestsService,
  ) {}

  @Get('contacts/:id/repayment-request')
  @ApiOperation({
    summary: 'What « Demander » would ask a linked person',
    description:
      'Their open shared claims (contested ones left out) and when the next request may be made: one every 7 days (#580).',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({
    type: RepaymentRequestStatusDto,
    description: 'Nothing to ask of a contact that is not linked.',
  })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  repaymentRequest(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RepaymentRequestStatusDto> {
    return this.requests.status(id)
  }

  @Post('contacts/:id/repayment-request')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Ask a linked person to repay',
    description:
      'Sends them a « Demande de remboursement » notification (their settings: phone, email or both) naming the open shared claims by title and day, never an amount (#580). One request every 7 days per person. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: RepaymentRequestStatusDto })
  @ApiConflictResponse({
    description: 'Not linked, or they owe nothing that can be asked.',
  })
  @ApiTooManyRequestsResponse({
    description: 'The last request is less than 7 days old.',
  })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  askRepayment(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RepaymentRequestStatusDto> {
    return this.requests.request(id)
  }

  @Post('contacts/:id/link')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Link a contact to a Capi user',
    description:
      'Asks the Capi user with this email to link (#561). The same answer whether such a user exists or not: the request waits for them. Nothing is shared before they accept. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: AskLinkDto })
  @ApiOkResponse({ type: ContactLinkInfoDto })
  @ApiBadRequestResponse({
    description: 'An archived contact, or the owner’s own email.',
  })
  @ApiConflictResponse({ description: 'The contact is already linked.' })
  @ApiNotFoundResponse({ description: 'Unknown contact.' })
  ask(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AskLinkDto,
  ): Promise<ContactLinkInfoDto> {
    return this.linked.ask(id, dto)
  }

  @Delete('contacts/:id/link')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Unlink a contact',
    description:
      'Cancels a request, or unlinks, from either side (#561). What was shared goes; each side keeps its own history. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown contact, or not linked.' })
  async unlink(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.linked.unlink(id)
  }

  @Post('contact-links/accept')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Accept a request to link',
    description:
      'Names the owner’s own contact for the one who asked: an existing one or a new one by name (#561). Session only.',
  })
  @ApiBody({ type: AcceptLinkDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'No contact, or an unknown one.' })
  @ApiConflictResponse({
    description: 'The contact is already linked, or the two already are.',
  })
  @ApiNotFoundResponse({ description: 'Unknown request.' })
  async accept(@Body() dto: AcceptLinkDto): Promise<void> {
    await this.linked.accept(dto)
  }

  @Post('contact-links/decline')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Decline a request to link',
    description: 'The request is deleted (#561). Session only.',
  })
  @ApiBody({ type: DeclineLinkDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Unknown request.' })
  async decline(@Body() dto: DeclineLinkDto): Promise<void> {
    await this.linked.decline(dto.linkId)
  }

  @Post('receivables/:id/agree')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Agree with what a linked person noted',
    description: '« D’accord » (#561). Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: ReceivableDto })
  @ApiNotFoundResponse({ description: 'Unknown item, or not noted for you.' })
  async agree(@Param('id', ParseUUIDPipe) id: string): Promise<ReceivableDto> {
    await this.linked.agree(id)
    return this.owed.findReceivable(id)
  }

  @Post('receivables/:id/dispute')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Dispute what a linked person noted',
    description:
      '« Contester », with a word for them (#561). It still counts until they change or remove it. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: DisputeClaimDto })
  @ApiOkResponse({ type: ReceivableDto })
  @ApiNotFoundResponse({ description: 'Unknown item, or not noted for you.' })
  async dispute(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisputeClaimDto,
  ): Promise<ReceivableDto> {
    await this.linked.dispute(id, dto.note)
    return this.owed.findReceivable(id)
  }

  @Put('receivables/:id/shared-title')
  @ApiOperation({
    summary: 'Title a linked person reads',
    description:
      'What the other reads for this share, instead of the expense’s category (#561); never the bank label. Session only.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: SharedTitleDto })
  @ApiOkResponse({ type: ReceivableDto })
  @ApiNotFoundResponse({ description: 'Unknown item, or not shared.' })
  async setTitle(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SharedTitleDto,
  ): Promise<ReceivableDto> {
    await this.linked.setTitle(id, dto.title)
    return this.owed.findReceivable(id)
  }

  @Get('shared-claims/expenses')
  @ApiOperation({
    summary: 'Expenses a claim noted for you may be on',
    description:
      'What a linked person noted as owed to you (#705), not linked yet: your expenses a week around its day with room for it, likeliest first.',
  })
  @ApiQuery({ name: 'claimId', type: String, format: 'uuid' })
  @ApiOkResponse({ type: [ExpenseGuessDto] })
  @ApiNotFoundResponse({ description: 'Nothing to link here.' })
  async expenses(
    @Query('claimId', ParseUUIDPipe) claimId: string,
  ): Promise<ExpenseGuessDto[]> {
    return this.linked.expenses(claimId)
  }

  @Post('shared-claims/link')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Link what a linked person noted to one of your expenses',
    description:
      '« D’accord » with the expense Capi found or another (#705): a share of it for them, of the noted amount. Session only.',
  })
  @ApiBody({ type: LinkPendingDto })
  @ApiOkResponse({ type: ReceivableDto })
  @ApiBadRequestResponse({
    description: 'Not an expense of yours, or no room.',
  })
  @ApiConflictResponse({ description: 'They already have a share of it.' })
  @ApiNotFoundResponse({ description: 'Nothing to link here.' })
  async linkPending(@Body() dto: LinkPendingDto): Promise<ReceivableDto> {
    return this.owed.linkPending(dto)
  }

  @Post('shared-claims/agree')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Agree with what a linked person noted, before linking it',
    description: '« D’accord » without an expense yet (#705). Session only.',
  })
  @ApiBody({ type: PendingClaimRefDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Nothing to answer here.' })
  async agreePending(@Body() dto: PendingClaimRefDto): Promise<void> {
    await this.linked.answerPending(dto.claimId, {
      state: 'accepted',
      disputeNote: null,
    })
  }

  @Post('shared-claims/dispute')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Dispute what a linked person noted, before linking it',
    description: '« Contester », with a word for them (#705). Session only.',
  })
  @ApiBody({ type: DisputePendingDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'Nothing to answer here.' })
  async disputePending(@Body() dto: DisputePendingDto): Promise<void> {
    await this.linked.answerPending(dto.claimId, {
      state: 'disputed',
      disputeNote: dto.note,
    })
  }
}
