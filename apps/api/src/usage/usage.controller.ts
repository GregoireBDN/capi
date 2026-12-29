import {
  Body,
  Controller,
  HttpCode,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import {
  AllowUnverifiedEmail,
  CurrentUser,
  JwtGuard,
  type RequestUser,
  TokenAccess,
} from '#/auth'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { ACCOUNT_LIMITS } from '#/throttle.config'
import { RecordUsageDto, UsageRefusalDto } from './usage.dto'
import { UsageService } from './usage.service'

/**
 * The testers' counters (#1523): what the apps count, and refusing it.
 * Outside the owner's transaction, like the identity tables (ADR 0009).
 */
@ApiTags('Usage')
@WithoutOwnerScope()
@Controller('usage')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class UsageController {
  constructor(private readonly usage: UsageService) {}

  @Post()
  @HttpCode(204)
  @AllowUnverifiedEmail()
  @ThrottlePerAccount(ACCOUNT_LIMITS.usage)
  @ApiOperation({
    summary: 'Count what a tester did (#1523)',
    description:
      'Seconds, pages, gestures and blockages, by name from closed lists. Nothing is written for someone who is not a tester or who refused; the answer is the same.',
  })
  @ApiBody({ type: RecordUsageDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ description: 'A name outside the lists.' })
  @ApiTooManyRequestsResponse()
  async record(
    @CurrentUser() { sub }: RequestUser,
    @Body() dto: RecordUsageDto,
  ): Promise<void> {
    await this.usage.record(sub, dto)
  }

  @Put('refusal')
  @HttpCode(204)
  @AllowUnverifiedEmail()
  @ApiOperation({
    summary: 'Refuse the counters, or accept them again (tester)',
    description:
      'Refusing deletes at once the time and the blockages counted so far.',
  })
  @ApiBody({ type: UsageRefusalDto })
  @ApiNoContentResponse()
  async refuse(
    @CurrentUser() { sub }: RequestUser,
    @Body() dto: UsageRefusalDto,
  ): Promise<void> {
    await this.usage.setRefusal(sub, dto.refused)
  }
}
