import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser, JwtGuard, type RequestUser, TokenAccess } from '#/auth'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'
import {
  BankConnectionDto,
  BankConnectionEndedDto,
  BankConnectionsDto,
  BankConsentStartedDto,
  ConnectableBankDto,
  FeedAccountDto,
  FinishBankConsentDto,
  RenewBankConsentDto,
  StartBankConsentDto,
} from './bank-connections.dto'
import { BankConnectionsService } from './bank-connections.service'
import { BankFeedsService } from './bank-feeds.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

/**
 * Bank connections (ADR 0014, #1312). Session only: a consent opens a bank
 * account, so no access token (MCP, scripts) ever sees or gives one.
 */
@ApiTags('Bank connections')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
@UseGuards(JwtGuard)
@TokenAccess('none')
@Controller('bank-connections')
export class BankConnectionsController {
  constructor(
    @Inject(BankConnectionsService)
    private readonly connections: BankConnectionsService,
    @Inject(BankFeedsService) private readonly feeds: BankFeedsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Bank connections and the accounts they feed' })
  @ApiOkResponse({ type: BankConnectionsDto })
  list(@CurrentUser() user: RequestUser): Promise<BankConnectionsDto> {
    return this.connections.list(user.sub)
  }

  @Get('banks')
  @ThrottlePerAccount(ACCOUNT_LIMITS.bankConsent)
  @ApiOperation({ summary: 'French banks that can be connected' })
  @ApiOkResponse({ type: [ConnectableBankDto] })
  @ApiBadGatewayResponse()
  @ApiServiceUnavailableResponse()
  banks(@CurrentUser() user: RequestUser): Promise<ConnectableBankDto[]> {
    return this.connections.banks(user.sub)
  }

  @Post()
  @ThrottlePerAccount(ACCOUNT_LIMITS.bankConsent)
  @ApiOperation({
    summary: 'Ask for a consent',
    description:
      'Answers with the bank’s page to open. The bank then sends the user back with a `state` and a `code`, good for an hour.',
  })
  @ApiBody({ type: StartBankConsentDto })
  @ApiCreatedResponse({ type: BankConsentStartedDto })
  @ApiNotFoundResponse({ description: 'No such provider for this user.' })
  @ApiConflictResponse({ description: 'The provider has no such bank.' })
  @ApiBadGatewayResponse()
  @ApiServiceUnavailableResponse()
  start(
    @CurrentUser() user: RequestUser,
    @Body() dto: StartBankConsentDto,
  ): Promise<BankConsentStartedDto> {
    return this.connections.start(user.sub, dto)
  }

  @Post('finish')
  @HttpCode(200)
  @ThrottlePerAccount(ACCOUNT_LIMITS.bankConsent)
  @ApiOperation({ summary: 'Save the consent the bank came back with' })
  @ApiBody({ type: FinishBankConsentDto })
  @ApiOkResponse({ type: BankConnectionDto })
  @ApiNotFoundResponse({ description: 'Not asked for, too old or used.' })
  @ApiConflictResponse({ description: 'The consent is already over.' })
  @ApiBadGatewayResponse()
  @ApiServiceUnavailableResponse()
  async finish(
    @CurrentUser() user: RequestUser,
    @Body() dto: FinishBankConsentDto,
  ): Promise<BankConnectionDto> {
    const id = await this.connections.finish(user.sub, dto)
    return this.connections.read(user.sub, id)
  }

  @Post(':id/renew')
  @ThrottlePerAccount(ACCOUNT_LIMITS.bankConsent)
  @ApiOperation({
    summary: 'Ask for a new consent for a connection',
    description:
      'The current consent stays until the bank answers. Accounts known from it keep what they feed.',
  })
  @ApiParam(ID_PARAM)
  @ApiBody({ type: RenewBankConsentDto, required: false })
  @ApiCreatedResponse({ type: BankConsentStartedDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'The provider has no such bank.' })
  @ApiBadGatewayResponse()
  @ApiServiceUnavailableResponse()
  renew(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    // The web app sends no body at all.
    @Body() dto?: RenewBankConsentDto,
  ): Promise<BankConsentStartedDto> {
    return this.connections.renew(user.sub, id, { returnTo: dto?.returnTo })
  }

  @Put(':id/accounts/:connectedAccountId')
  @HttpCode(204)
  @ApiOperation({ summary: 'Choose the account a bank account feeds' })
  @ApiParam(ID_PARAM)
  @ApiParam({ name: 'connectedAccountId', type: String, format: 'uuid' })
  @ApiBody({ type: FeedAccountDto })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiConflictResponse({
    description: 'The account takes no import, or the bank’s is not in euros.',
  })
  feed(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('connectedAccountId', ParseUUIDPipe) connectedAccountId: string,
    @Body() { accountId }: FeedAccountDto,
  ): Promise<void> {
    return this.feeds.set(id, connectedAccountId, accountId)
  }

  @Delete(':id')
  @ThrottlePerAccount(ACCOUNT_LIMITS.bankConsent)
  @ApiOperation({
    summary: 'End a connection',
    description: 'The consent ends at the provider; what was imported stays.',
  })
  @ApiParam(ID_PARAM)
  @ApiOkResponse({ type: BankConnectionEndedDto })
  @ApiNotFoundResponse()
  @ApiServiceUnavailableResponse({
    description: 'The provider does not answer: nothing changed, try again.',
  })
  end(@Param('id', ParseUUIDPipe) id: string): Promise<BankConnectionEndedDto> {
    return this.connections.end(id)
  }
}
