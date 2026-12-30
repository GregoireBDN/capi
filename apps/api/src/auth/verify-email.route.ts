import { applyDecorators, UseGuards } from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiOkResponse,
  ApiOperation,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { AllowUnverifiedEmail } from '#/auth/decorators/allow-unverified-email.decorator'
import { VerifyEmailDto } from '#/auth/dto/auth.dto'
import { OptionalSessionGuard } from '#/auth/guards/optional-session.guard'

/**
 * `POST /api/auth/verify-email`: public, and reads the session when there
 * is one (#1747), since the link of an account made from a link to share
 * counts only from that account's own session.
 */
export const VerifyEmailRoute = () =>
  applyDecorators(
    UseGuards(OptionalSessionGuard),
    AllowUnverifiedEmail(),
    ApiOperation({
      summary: 'Verify an address with its emailed link',
      description:
        "Public. The link of an account made from a link to share verifies the address only when sent with that account's own session.",
    }),
    ApiBody({ type: VerifyEmailDto }),
    ApiOkResponse({ schema: { example: { success: true } } }),
    ApiBadRequestResponse({ description: 'Invalid, used or expired link.' }),
    ApiUnauthorizedResponse({
      description:
        'The account was made from a link to share and the request is not from its session: sign in to it, then send the link again.',
    }),
  )
