import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { AuthService } from '#/auth/auth.service'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import type { RequestUser } from '#/auth/request-user'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { readKeyCookie, setSessionCookies } from '#/auth/session-cookies'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import {
  EmailCodeSentDto,
  RecoveryCodesDto,
  SecondFactorStatusDto,
  SecondFactorTokenDto,
  TotpCodeDto,
  TotpSetupDto,
  VerifySecondFactorDto,
} from './second-factor.dto'
import { SecondFactorService } from './second-factor.service'
import type { Edge } from '#/common/http/edge'
import { RequestEdge } from '#/common/http/request-edge.decorator'

const FRESH =
  'Needs a fresh session: a password or passkey sign-in within the last 5 minutes.'

/**
 * The second step of a password sign-in (#566) and the factors behind it:
 * the authenticator app and the recovery codes (passkeys have their own
 * routes). Everything but the sign-in step needs the session: an access
 * token never reads or changes them.
 */
@ApiTags('Second factor')
@TokenAccess('none')
@WithoutOwnerScope()
@Controller('auth/second-factor')
export class SecondFactorController {
  constructor(
    @Inject(SecondFactorService)
    private readonly secondFactor: SecondFactorService,
    @Inject(AuthService) private readonly auth: AuthService,
    @Optional()
    @Inject(UserKeysService)
    private readonly keys?: UserKeysService,
  ) {}

  @Post('verify')
  @HttpCode(200)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.secondFactorVerify },
  })
  @ApiOperation({
    summary: 'Finish a password sign-in with a code',
    description:
      'A code sent by email, one from the authenticator app, or a recovery code. Each works once. Five wrong codes in a row make the account wait 15 minutes (429 with `Retry-After`). Sets the same session cookies as a passkey sign-in.',
  })
  @ApiBody({ type: VerifySecondFactorDto })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiUnauthorizedResponse({
    description: 'Wrong, used or expired code; expired step (sign in again).',
  })
  @ApiTooManyRequestsResponse()
  async verify(
    @Body() body: VerifySecondFactorDto,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @RequestEdge() edge: Edge,
    @Headers('user-agent') userAgent?: string,
  ): Promise<void> {
    let userId: string
    try {
      userId = await this.secondFactor.verifyChallenge(body.token, body.code)
    } catch (error) {
      withRetryAfter(reply, error)
      throw error
    }
    // The data key the password opened (#745): the challenge's wrapped
    // copy, opened by the key cookie's secret set at the password step.
    const dataKey =
      this.keys?.openGrant(
        userId,
        this.secondFactor.challengeDataKey(body.token),
        readKeyCookie(req),
        'challenge',
      ) ?? null
    setSessionCookies(
      reply,
      await this.auth.createSession(userId, {
        method: 'password',
        userAgent,
        edge,
        dataKey,
      }),
    )
    await reply.send({ success: true })
  }

  @Post('email')
  @HttpCode(200)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.secondFactorEmail },
  })
  @ApiOperation({
    summary:
      'Send the second step’s code by email (the email chosen, or « Renvoyer »)',
    description:
      'The earlier code stops working. At most one every 30 seconds: a quicker ask sends nothing.',
  })
  @ApiBody({ type: SecondFactorTokenDto })
  @ApiOkResponse({ type: EmailCodeSentDto })
  @ApiUnauthorizedResponse({ description: 'Expired step: sign in again.' })
  @ApiTooManyRequestsResponse()
  sendEmail(@Body() body: SecondFactorTokenDto): Promise<EmailCodeSentDto> {
    return this.secondFactor.resendEmailCode(body.token)
  }

  @Get()
  @UseGuards(JwtGuard)
  @ApiCookieAuth('token')
  @ApiOperation({ summary: 'The signed-in user’s second factors' })
  @ApiOkResponse({ type: SecondFactorStatusDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  status(@CurrentUser() user: RequestUser): Promise<SecondFactorStatusDto> {
    return this.secondFactor.status(user.sub)
  }

  @Post('totp/setup')
  @HttpCode(200)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Start adding an authenticator app',
    description: `A new secret, working once its first code is confirmed; the current app keeps working until then. ${FRESH}`,
  })
  @ApiOkResponse({ type: TotpSetupDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  setupTotp(@CurrentUser() user: RequestUser): Promise<TotpSetupDto> {
    return this.secondFactor.setupTotp(user.sub)
  }

  @Post('totp/confirm')
  @HttpCode(200)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.secondFactorVerify },
  })
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Confirm the new authenticator app with its first code',
    description: `It replaces the previous app. Answers the first recovery codes when the account has none left (shown once). ${FRESH}`,
  })
  @ApiBody({ type: TotpCodeDto })
  @ApiOkResponse({ type: RecoveryCodesDto })
  @ApiBadRequestResponse({
    description: 'No app being set up, or a wrong code.',
  })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  confirmTotp(
    @CurrentUser() user: RequestUser,
    @Body() body: TotpCodeDto,
  ): Promise<RecoveryCodesDto> {
    return this.secondFactor.confirmTotp(user.sub, body.code)
  }

  @Delete('totp')
  @HttpCode(204)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Remove the authenticator app',
    description: `Codes then come by email. ${FRESH}`,
  })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: 'No app.' })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  async removeTotp(@CurrentUser() user: RequestUser): Promise<void> {
    await this.secondFactor.removeTotp(user.sub)
  }

  @Post('recovery-codes')
  @HttpCode(200)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Make ten new recovery codes',
    description: `Shown once; the previous ones stop working. ${FRESH}`,
  })
  @ApiOkResponse({ type: RecoveryCodesDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  async regenerateRecoveryCodes(
    @CurrentUser() user: RequestUser,
  ): Promise<RecoveryCodesDto> {
    return {
      recoveryCodes: await this.secondFactor.regenerateRecoveryCodes(user.sub),
    }
  }
}

/** A 429 from the account's wait carries `Retry-After`, in seconds. */
function withRetryAfter(reply: FastifyReply, error: unknown): void {
  if (
    error instanceof HttpException &&
    error.getStatus() === HttpStatus.TOO_MANY_REQUESTS
  ) {
    const body = error.getResponse() as { retryAfter?: number }
    if (body.retryAfter) reply.header('Retry-After', String(body.retryAfter))
  }
}
