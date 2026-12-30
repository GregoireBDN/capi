import {
  Logger,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Optional,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { SkipThrottle, Throttle } from '@nestjs/throttler'
import type { FastifyReply, FastifyRequest } from 'fastify'
import {
  SESSION_USER_THROTTLER,
  THROTTLE_LIMITS,
  THROTTLE_TTL,
} from '#/throttle.config'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { AuthService, SignInWaitException } from '#/auth/auth.service'
import { demoSignInAllowed } from '#/auth/demo-sign-in'
import {
  ChangePasswordDto,
  DemoSignInStatusDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ProofOfWorkChallengeDto,
  RegistrationStatusDto,
  ResendVerificationDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from '#/auth/dto/auth.dto'
import { AllowUnverifiedEmail } from '#/auth/decorators/allow-unverified-email.decorator'
import { ProofOfWorkService } from '#/auth/proof-of-work/proof-of-work.service'
import { SignInFailures } from '#/auth/proof-of-work/sign-in-failures'
import { addressBucket } from '#/common/http/address-bucket'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { VerifyEmailRoute } from '#/auth/verify-email.route'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import {
  clearSessionCookies,
  readKeyCookie,
  readRefreshCookie,
  setKeyCookie,
  setSessionCookies,
} from '#/auth/session-cookies'
import { secondStepRequired } from '#/auth/second-factor/factors'
import { LoginResultDto } from '#/auth/second-factor/second-factor.dto'
import { SecondFactorService } from '#/auth/second-factor/second-factor.service'
import { UserDto } from './dto/user.dto'
import { env } from '#/config/env'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { requestDoor } from '#/auth/request-door.decorator'

const demoSignInConfig = () => ({
  enabled: env.DEMO_AUTO_SIGN_IN,
  databaseUrl: env.DATABASE_URL,
  stagingDatabase: env.DEMO_STAGING_DATABASE,
})

@ApiTags('Auth')
@WithoutOwnerScope()
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name)

  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(ProofOfWorkService)
    private readonly proofOfWork: ProofOfWorkService,
    @Inject(SignInFailures) private readonly signInFailures: SignInFailures,
    @Inject(SecondFactorService)
    private readonly secondFactor: SecondFactorService,
    @Optional()
    @Inject(UserKeysService)
    private readonly keys?: UserKeysService,
  ) {}

  @Get('me')
  // Asked by every page (the SSR guard, then the browser): one lookup by
  // primary key, left to the per-address bucket only (#824).
  @SkipThrottle({ [SESSION_USER_THROTTLER.name]: true })
  @UseGuards(JwtGuard)
  @AllowUnverifiedEmail()
  @ApiCookieAuth('token')
  @ApiOkResponse({ type: UserDto })
  async me(@Req() req: FastifyRequest) {
    const { sub } = (req as FastifyRequest & { user: { sub: string } }).user
    const user = await this.authService.getUser(sub)
    // A token outliving its user (deleted account, reset database) is a
    // signed-out session: 401, never an empty 200 the web cannot read.
    if (!user) throw new UnauthorizedException()
    return user
  }

  /**
   * Single-user instance: lets the web app hide the sign-up form once the
   * owner account exists.
   */
  @Get('registration-status')
  @ApiOkResponse({ type: RegistrationStatusDto })
  async registrationStatus(): Promise<RegistrationStatusDto> {
    return { open: await this.authService.isRegistrationOpen() }
  }

  /**
   * A challenge for the proof of work of the public auth forms (#567): the
   * browser solves it while the form is filled and sends it with the form.
   */
  @Get('proof-of-work')
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.proofOfWork },
  })
  @ApiOkResponse({ type: ProofOfWorkChallengeDto })
  proofOfWorkChallenge(): ProofOfWorkChallengeDto {
    return this.proofOfWork.issue()
  }

  @Post('register')
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.register } })
  @ApiBody({ type: RegisterDto })
  @ApiCreatedResponse({ schema: { example: { success: true } } })
  @ApiForbiddenResponse({
    description:
      'Registration is closed (an account already exists), or the proof of work is missing or invalid.',
  })
  async register(
    @Body() dto: RegisterDto,
    @Res() reply: FastifyReply,
    @Headers('user-agent') userAgent?: string,
  ) {
    this.proofOfWork.require(dto.proof)
    const tokens = await this.authService.register(dto, userAgent)
    setSessionCookies(reply, tokens)
    await reply.status(201).send({ success: true })
  }

  @Post('login')
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @HttpCode(200)
  @ApiOperation({
    summary: 'Sign in with the password',
    description:
      'With the right password, either the session cookies (`success`), or the second step (#566): `secondFactor` holds its token and how to pass it (`POST /auth/second-factor/verify` with a code sent by email or from the app; a passkey sign-in also does).',
  })
  @ApiBody({ type: LoginDto })
  @ApiOkResponse({ type: LoginResultDto })
  @ApiForbiddenResponse({
    description:
      'After a failed attempt from this address or for this email (15 minutes), the proof of work is missing or invalid.',
  })
  @ApiTooManyRequestsResponse({
    description:
      'Too many attempts from this IP, or for this address whoever sends them (#565): try again after `Retry-After` seconds. The same for an address with or without an account.',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Headers('user-agent') userAgent?: string,
  ) {
    const door = requestDoor(req)
    // A proof sent anyway (the web always sends one) is spent only when
    // asked for: a valid one stays usable for its next form (#567).
    if (this.signInFailures.proofRequired(addressBucket(req.ip), dto.email))
      this.proofOfWork.require(dto.proof)
    let user
    try {
      user = await this.authService.checkPassword(dto)
    } catch (error) {
      if (error instanceof SignInWaitException) {
        void reply.header('Retry-After', String(error.retryAfterSeconds))
      }
      if (error instanceof UnauthorizedException)
        this.signInFailures.record(addressBucket(req.ip), dto.email)
      throw error
    }
    // Before the second step: no code is sent to an admin who is not on
    // their own site (#568, #1764), the session would be refused anyway.
    await this.authService.refuseAdminElsewhere(user.id, door)
    if (
      secondStepRequired(user.email, {
        required: env.secondFactorRequired,
        databaseUrl: env.DATABASE_URL,
        nodeEnv: process.env['NODE_ENV'],
        stagingDatabase: env.DEMO_STAGING_DATABASE,
      })
    ) {
      // The data key waits for the second step wrapped in the challenge,
      // its secret in the key cookie: neither opens it alone (#745).
      const grant =
        user.dataKey && this.keys
          ? this.keys.sessionGrant(user.id, user.dataKey, 'challenge')
          : null
      if (grant) setKeyCookie(reply, grant.secret)
      await reply.send({
        secondFactor: await this.secondFactor.challenge(user.id, grant?.stored),
      })
      return
    }
    setSessionCookies(
      reply,
      await this.authService.createSession(user.id, {
        method: 'password',
        userAgent,
        door,
        dataKey: user.dataKey,
      }),
    )
    await reply.send({ success: true })
  }

  @Post('refresh')
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.refresh } })
  @HttpCode(200)
  @ApiOkResponse({ schema: { example: { success: true } } })
  async refresh(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    const token = readRefreshCookie(req)
    if (!token) {
      // The reason only (#292): a browser holding no (or a wrongly named)
      // refresh cookie.
      this.logger.warn('Session refresh refused: no cookie')
      throw new UnauthorizedException()
    }
    const tokens = await this.authService.rotateRefreshToken(
      token,
      new Date(),
      requestDoor(req),
    )
    setSessionCookies(reply, tokens)
    await reply.send({ success: true })
  }

  /**
   * Whether this server signs in the demo account by itself (#608): only a
   * pull request preview that asked for it (`demo-sign-in.ts`).
   */
  @Get('demo-sign-in')
  @ApiOkResponse({ type: DemoSignInStatusDto })
  demoSignInStatus(): DemoSignInStatusDto {
    return { available: demoSignInAllowed(demoSignInConfig()) }
  }

  /**
   * Signs in the demo account of a pull request preview (#608). 404 anywhere
   * else, production included: the route behaves as if it did not exist.
   */
  @Post('demo-sign-in')
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @HttpCode(200)
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiNotFoundResponse({ description: 'No demo sign-in on this server.' })
  async demoSignIn(
    @Res() reply: FastifyReply,
    @Headers('user-agent') userAgent?: string,
  ) {
    if (!demoSignInAllowed(demoSignInConfig())) throw new NotFoundException()
    const tokens = await this.authService.signInDemo(userAgent)
    if (!tokens) throw new NotFoundException()
    this.logger.log('Demo sign-in')
    setSessionCookies(reply, tokens)
    await reply.send({ success: true })
  }

  @Post('logout')
  @ApiOkResponse({ schema: { example: { success: true } } })
  async logout(@Req() req: FastifyRequest, @Res() reply: FastifyReply) {
    await this.authService.revokeSession(readRefreshCookie(req))
    // Drop pages and API responses the browser may still hold in its HTTP
    // cache. Not "storage": it would also unregister the service worker and
    // wipe its (non-sensitive) shell cache and the theme preference; not
    // "cookies": the session cookies are cleared explicitly below.
    await clearSessionCookies(reply.header('Clear-Site-Data', '"cache"')).send({
      success: true,
    })
  }

  @Post('forgot-password')
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.forgotPassword },
  })
  @HttpCode(200)
  @ApiBody({ type: ForgotPasswordDto })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiForbiddenResponse({
    description: 'The proof of work is missing or invalid.',
  })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    // Checked before anything reads the address: the same answer for a
    // known and an unknown one (#733).
    this.proofOfWork.require(dto.proof)
    // Answers before any lookup or email: same answer, same time (#733).
    this.authService.requestPasswordReset(dto)
    return { success: true }
  }

  @Post('reset-password')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Set a new password from an emailed link',
    description:
      'Ends every session; also revokes the personal access tokens with `revokeAccessTokens`.',
  })
  @ApiBody({ type: ResetPasswordDto })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiBadRequestResponse({
    description:
      'Invalid, expired or used link; invalid new password; wrong recovery key, or none without `loseEncryptedText` (#745).',
  })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.authService.resetPassword(dto.token, dto.password, {
      revokeAccessTokens: dto.revokeAccessTokens,
      recoveryKey: dto.recoveryKey,
      loseEncryptedText: dto.loseEncryptedText,
    })
    return { success: true }
  }

  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @UseGuards(JwtGuard, FreshAuthGuard)
  @TokenAccess('none')
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Change the password of the signed-in user',
    description:
      'Needs the current password and a fresh session (a password or passkey sign-in within the last 5 minutes). Ends every other session; this one stays signed in. Also revokes the personal access tokens with `revokeAccessTokens`.',
  })
  @ApiBody({ type: ChangePasswordDto })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiBadRequestResponse({
    description:
      'Wrong current password, invalid new password, or the same password.',
  })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  @ApiTooManyRequestsResponse({
    description:
      'Too many attempts from this IP, or too many wrong passwords for this account (the sign-in lockout, #827): try again after `Retry-After` seconds.',
  })
  async changePassword(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() dto: ChangePasswordDto,
  ) {
    const { sub } = (req as FastifyRequest & { user: { sub: string } }).user
    const refreshToken = readRefreshCookie(req)
    try {
      await this.authService.changePassword(
        sub,
        dto,
        refreshToken,
        (await this.keys?.sessionDataKey(
          sub,
          refreshToken,
          readKeyCookie(req),
        )) ?? null,
      )
    } catch (error) {
      // The current password is under the sign-in lockout (#827).
      if (error instanceof SignInWaitException)
        void reply.header('Retry-After', String(error.retryAfterSeconds))
      throw error
    }
    return { success: true }
  }

  @Post('verify-email')
  @HttpCode(200)
  @VerifyEmailRoute()
  async verifyEmail(@Req() req: FastifyRequest, @Body() dto: VerifyEmailDto) {
    await this.authService.verifyEmail(dto.token, req.user?.sub ?? null)
    return { success: true }
  }

  @Post('resend-verification')
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.resendVerification },
  })
  @HttpCode(200)
  @UseGuards(JwtGuard)
  @AllowUnverifiedEmail()
  @ApiCookieAuth('token')
  @ApiBody({ type: ResendVerificationDto, required: false })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiForbiddenResponse({
    description: 'The proof of work is missing or invalid.',
  })
  async resendVerification(
    @Req() req: FastifyRequest,
    @Body() dto: ResendVerificationDto = {},
  ) {
    this.proofOfWork.require(dto?.proof)
    const { sub } = (req as FastifyRequest & { user: { sub: string } }).user
    await this.authService.resendVerification(sub)
    return { success: true }
  }
}
