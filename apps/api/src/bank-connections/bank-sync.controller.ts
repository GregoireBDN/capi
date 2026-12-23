import {
  Controller,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadGatewayResponse,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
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
import { BankSyncDto } from './bank-sync.dto'
import { BankSyncService } from './bank-sync.service'

const ID_PARAM = { name: 'id', type: String, format: 'uuid' } as const

/** Reading a connected bank account (#1313). Session only, like its consent. */
@ApiTags('Bank connections')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
@UseGuards(JwtGuard)
@TokenAccess('none')
@Controller('bank-connections')
export class BankSyncController {
  constructor(
    @Inject(BankSyncService) private readonly syncs: BankSyncService,
  ) {}

  @Post(':id/accounts/:connectedAccountId/sync')
  @HttpCode(200)
  @ThrottlePerAccount(ACCOUNT_LIMITS.bankConsent)
  @ApiOperation({
    summary: 'Read a bank account into an import to confirm',
    description:
      'Reads whole days up to yesterday, from a few days before the last one read, and previews them like a file: nothing is written in the account until `POST /imports/{id}/commit`. Replaces the last such preview never confirmed.',
  })
  @ApiParam(ID_PARAM)
  @ApiParam({ name: 'connectedAccountId', type: String, format: 'uuid' })
  @ApiOkResponse({ type: BankSyncDto })
  @ApiNotFoundResponse()
  @ApiConflictResponse({ description: 'It feeds no account.' })
  @ApiBadGatewayResponse()
  @ApiServiceUnavailableResponse()
  sync(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) connectionId: string,
    @Param('connectedAccountId', ParseUUIDPipe) connectedAccountId: string,
  ): Promise<BankSyncDto> {
    return this.syncs.sync(user.sub, { connectionId, connectedAccountId })
  }
}
