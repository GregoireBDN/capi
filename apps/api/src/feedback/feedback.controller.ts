import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { CurrentUser, JwtGuard, type RequestUser, TokenAccess } from '#/auth'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { ACCOUNT_LIMITS } from '#/throttle.config'
import { SendFeedbackDto } from './feedback.dto'
import { FeedbackService } from './feedback.service'

/** What a tester sends about Capi (#1685). Session only. */
@ApiTags('Feedback')
@Controller('feedback')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
@ApiUnauthorizedResponse()
@ApiForbiddenResponse({ description: 'Called with an access token.' })
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post()
  @HttpCode(204)
  @ThrottlePerAccount(ACCOUNT_LIMITS.feedback)
  @ApiOperation({
    summary: 'Send a picture of a page and a few words (tester)',
    description:
      'Encrypted, read by the admin only. At least a text or a picture.',
  })
  @ApiBody({ type: SendFeedbackDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description: 'Nothing said, not a JPEG, or over 400 KiB.',
  })
  @ApiNotFoundResponse({ description: 'Not a tester.' })
  @ApiTooManyRequestsResponse()
  async send(
    @CurrentUser() { sub }: RequestUser,
    @Body() dto: SendFeedbackDto,
  ): Promise<void> {
    await this.feedback.send(sub, dto)
  }
}
