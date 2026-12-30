import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiExcludeEndpoint,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { AuthService, SignInWaitException } from '#/auth/auth.service'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { ProofOfWorkService } from '#/auth/proof-of-work/proof-of-work.service'
import { SignInFailures } from '#/auth/proof-of-work/sign-in-failures'
import type { RequestUser } from '#/auth/request-user'
import { SESSION_COOKIES, setSessionCookies } from '#/auth/session-cookies'
import { addressBucket } from '#/common/http/address-bucket'
import type { Door } from '#/common/http/door'
import { RequestDoor } from '#/auth/request-door.decorator'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import {
  AppLinkDto,
  AppPhotoDto,
  DriveStartDto,
  LinkedIdentityDto,
  OidcPasswordDto,
  OidcProvidersDto,
  OidcStartDto,
  OidcStartQueryDto,
  OutsidePhotoDto,
} from './oidc.dto'
import {
  OIDC_FLOW_TTL_SECONDS,
  OIDC_STEP_TTL_SECONDS,
  type CallbackOutcome,
} from './flow'
import { IdentityLinks } from './identity-links'
import { OidcService } from './oidc.service'
import { PhotoOffers } from './photo-offers'
import { DRIVE_PICKER_CONFIG, type DrivePickerConfig } from './providers'

/** The browser's cookies for the trip to the provider and the step after it. */
const OIDC_COOKIES = {
  flow: `${SESSION_COOKIES.secure ? '__Host-' : ''}oidc_flow`,
  step: `${SESSION_COOKIES.secure ? '__Host-' : ''}oidc_step`,
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: SESSION_COOKIES.secure,
    maxAge,
  } as const
}

function clearOptions() {
  return {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: SESSION_COOKIES.secure,
  } as const
}

/**
 * `back` with `drive=<state>` (or `photo=<state>`) added: the page opens
 * the Picker (or the picture) or says why not.
 */
function driveLanding(
  back: string,
  state: 'ouvert' | 'erreur' | 'google',
  key: 'drive' | 'photo' = 'drive',
): string {
  const url = new URL(back, 'http://app.invalid')
  url.searchParams.set(key, state)
  // `/./`-style paths may normalize to `//host`: never leave the app.
  const path = url.pathname.startsWith('//') ? '/' : url.pathname
  return `${path}${url.search}`
}

/** The phone app's sign-in screen (#1332), by its own scheme. */
const APP_SIGN_IN = 'capi://connexion'
/** The phone app's « Google » panel of Réglages › Sécurité (#1520). */
const APP_LINK = 'capi://google'
/** The phone app's Réglages › Compte, back with Google's picture (#1580). */
const APP_PHOTO = 'capi://settings/account'

/**
 * The phone app has its own cookies, not the browser's: the step goes back
 * in the address. Alone it opens nothing: it also takes the secret the app
 * kept, and the password.
 */
function appLandingOf(outcome: CallbackOutcome): string {
  if (outcome.kind === 'link_step') return `${APP_LINK}?etape=${outcome.step}`
  if (outcome.kind === 'photo_step') return `${APP_PHOTO}?etape=${outcome.step}`
  if (outcome.kind === 'failed' && outcome.intent === 'app_photo')
    return `${APP_PHOTO}?google=erreur`
  if (outcome.kind === 'failed' && outcome.intent === 'app_link')
    return `${APP_LINK}?google=erreur`
  if (outcome.kind === 'sign_in')
    return `${APP_SIGN_IN}?etape=${outcome.stepToken}`
  return `${APP_SIGN_IN}?google=${outcome.kind === 'unknown' ? 'inconnu' : 'erreur'}`
}

/** The web page each outcome lands on (relative: the web origin). */
function landingOf(outcome: CallbackOutcome): string {
  if (
    outcome.kind === 'link_step' ||
    outcome.kind === 'photo_step' ||
    ('app' in outcome && outcome.app)
  )
    return appLandingOf(outcome)
  switch (outcome.kind) {
    case 'photo':
      return driveLanding(outcome.back, 'google', 'photo')
    case 'drive':
      return driveLanding(outcome.back, 'ouvert')
    case 'sign_in':
      return '/auth?etape=google'
    case 'unknown':
      return '/auth?google=inconnu'
    case 'linked':
      return '/settings/security?google=lie'
    case 'taken':
      return '/settings/security?google=pris'
    case 'failed':
      return failedLanding(outcome)
  }
}

/** A refused trip goes back where it was asked from. */
function failedLanding({
  intent,
  back,
}: Extract<CallbackOutcome, { kind: 'failed' }>): string {
  if (intent === 'drive' && back) return driveLanding(back, 'erreur')
  if (intent === 'photo' && back) return driveLanding(back, 'erreur', 'photo')
  return intent === 'link'
    ? '/settings/security?google=erreur'
    : '/auth?google=erreur'
}

/** What the phone app's `intent` starts. */
const APP_INTENTS = { link: 'app_link', photo: 'app_photo' } as const

/**
 * Sign in with an outside account (#896, ADR 0012). Google proves who is
 * there; the session opens only once Face ID (a passkey sign-in, its own
 * routes) or the password opens the data key. Linking and unlinking need a
 * fresh session; nothing here is open to access tokens.
 */
@ApiTags('Auth')
@TokenAccess('none')
@WithoutOwnerScope()
@Controller('auth/oidc')
export class OidcController {
  constructor(
    @Inject(OidcService) private readonly oidc: OidcService,
    @Inject(IdentityLinks) private readonly links: IdentityLinks,
    @Inject(PhotoOffers) private readonly photos: PhotoOffers,
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ProofOfWorkService)
    private readonly proofOfWork: ProofOfWorkService,
    @Inject(SignInFailures) private readonly signInFailures: SignInFailures,
    @Inject(DRIVE_PICKER_CONFIG)
    private readonly drivePicker: DrivePickerConfig | null,
  ) {}

  @Get('providers')
  @ApiOperation({
    summary: 'The outside accounts this server signs in with',
    description: 'Empty when none is set up (staging, previews, local runs).',
  })
  @ApiOkResponse({ type: OidcProvidersDto })
  providers(): OidcProvidersDto {
    return { providers: this.oidc.enabled() }
  }

  @Get(':provider/start')
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @ApiExcludeEndpoint()
  start(
    @Param('provider') provider: string,
    @Query() { app, intent }: OidcStartQueryDto,
    @Res() reply: FastifyReply,
  ): void {
    // A link or a photo from the phone app is bound to the secret the app keeps.
    if (intent && !app) throw new BadRequestException()
    const { url, flow } = this.oidc.start(
      provider,
      intent ? APP_INTENTS[intent] : 'sign_in',
      { app },
    )
    void reply
      .header('Cache-Control', 'no-store')
      .cookie(OIDC_COOKIES.flow, flow, cookieOptions(OIDC_FLOW_TTL_SECONDS))
      .redirect(url, 302)
  }

  @Post(':provider/link')
  @HttpCode(200)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @ApiCookieAuth('token')
  @ApiParam({ name: 'provider', enum: ['google'] })
  @ApiOperation({
    summary: 'Start linking an outside account to this account',
    description:
      'Answers the provider’s page to open; back from it, the account is linked. Needs a fresh session. Never for the admin account.',
  })
  @ApiOkResponse({ type: OidcStartDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, the admin account, or called with an access token.',
  })
  @ApiNotFoundResponse({ description: 'Provider not set up.' })
  async link(
    @Param('provider') provider: string,
    @CurrentUser() user: RequestUser,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    await this.oidc.refuseAdmin(user.sub)
    const { url, flow } = this.oidc.start(provider, 'link', {
      userId: user.sub,
    })
    await reply
      .cookie(OIDC_COOKIES.flow, flow, cookieOptions(OIDC_FLOW_TTL_SECONDS))
      .send({ url } satisfies OidcStartDto)
  }

  @Post(':provider/link/app')
  @HttpCode(204)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @ApiCookieAuth('token')
  @ApiParam({ name: 'provider', enum: ['google'] })
  @ApiOperation({
    summary: 'Finish linking an outside account from the phone app (#1520)',
    description:
      'The app opens `start?app=<challenge>&intent=link` in the phone’s sign-in window, which shares no cookie with it, and comes back with a step. This route, called with the app’s own session, takes that step and the secret behind the challenge, and links. Needs a fresh session. Never for the admin account.',
  })
  @ApiBody({ type: AppLinkDto })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({
    description:
      'The step is unknown, expired, already used, or not this app’s.',
  })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, the admin account, or called with an access token.',
  })
  @ApiNotFoundResponse({ description: 'Provider not set up.' })
  @ApiConflictResponse({
    description: 'That outside account is linked to another account.',
  })
  async linkFromApp(
    @Param('provider') provider: string,
    @Body() body: AppLinkDto,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    const { id } = this.oidc.provider(provider)
    await this.oidc.refuseAdmin(user.sub)
    await this.links.finishFromApp(user.sub, id, body)
  }

  @Post(':provider/drive')
  @HttpCode(200)
  @UseGuards(JwtGuard)
  @ApiCookieAuth('token')
  @ApiParam({ name: 'provider', enum: ['google'] })
  @ApiOperation({
    summary: 'Ask Google for the files the person will pick in Drive (#898)',
    description:
      'Answers Google’s page to open (scope `drive.file`, asked apart from the sign-in); back from it, the API holds the access for about an hour, in memory only, and the browser lands on `back` with `drive=ouvert` (or `drive=erreur`). 404 when Drive is not set up.',
  })
  @ApiBody({ type: DriveStartDto })
  @ApiOkResponse({ type: OidcStartDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description: 'The admin account, or called with an access token.',
  })
  @ApiNotFoundResponse({ description: 'Drive not set up.' })
  async drive(
    @Param('provider') provider: string,
    @Body() body: DriveStartDto,
    @CurrentUser() user: RequestUser,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    if (provider !== 'google' || !this.drivePicker)
      throw new NotFoundException()
    await this.oidc.refuseAdmin(user.sub)
    const { url, flow } = this.oidc.start(provider, 'drive', {
      userId: user.sub,
      back: body.back,
    })
    await reply
      .cookie(OIDC_COOKIES.flow, flow, cookieOptions(OIDC_FLOW_TTL_SECONDS))
      .send({ url } satisfies OidcStartDto)
  }

  @Post(':provider/photo')
  @HttpCode(200)
  @UseGuards(JwtGuard)
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @ApiCookieAuth('token')
  @ApiParam({ name: 'provider', enum: ['google'] })
  @ApiOperation({
    summary: 'Ask the provider for the person’s picture (#1580)',
    description:
      'Answers the provider’s page to open (scope `openid profile`, asked apart from the sign-in, only when the person asks for their picture); back from it, the API holds the picture for five minutes, in memory only, and the browser lands on `back` with `photo=google` (or `photo=erreur`). Nothing is linked or stored.',
  })
  @ApiBody({ type: DriveStartDto })
  @ApiOkResponse({ type: OidcStartDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description: 'The admin account, or called with an access token.',
  })
  @ApiNotFoundResponse({ description: 'Provider not set up.' })
  async photo(
    @Body() body: DriveStartDto,
    @CurrentUser() user: RequestUser,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    await this.oidc.refuseAdmin(user.sub)
    const { provider } = reply.request.params as { provider: string }
    const { url, flow } = this.oidc.start(provider, 'photo', {
      userId: user.sub,
      back: body.back,
    })
    await reply
      .cookie(OIDC_COOKIES.flow, flow, cookieOptions(OIDC_FLOW_TTL_SECONDS))
      .send({ url } satisfies OidcStartDto)
  }

  @Post(':provider/photo/take')
  @HttpCode(200)
  @UseGuards(JwtGuard)
  @ApiCookieAuth('token')
  @ApiParam({ name: 'provider', enum: ['google'] })
  @ApiOperation({
    summary: 'The provider’s picture that waits for this account (#1580)',
    description:
      'Handed out once, as a `data:` address, to be cut and saved like any other photo (`PUT /api/profile/photo`). The web sends no body; the phone app sends the step it came back with and the secret it started with.',
  })
  @ApiBody({ type: AppPhotoDto })
  @ApiOkResponse({ type: OutsidePhotoDto })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  @ApiNotFoundResponse({
    description: 'Nothing waits: expired, already taken, or not this app’s.',
  })
  takePhoto(
    @Param('provider') provider: string,
    @Body() { step, verifier }: AppPhotoDto,
    @CurrentUser() user: RequestUser,
  ): OutsidePhotoDto {
    this.oidc.provider(provider)
    if ((step === undefined) !== (verifier === undefined))
      throw new BadRequestException()
    const image = this.photos.take(
      user.sub,
      step && verifier ? { step, verifier } : undefined,
    )
    if (!image) throw new NotFoundException()
    return { image }
  }

  @Get(':provider/callback')
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @ApiExcludeEndpoint()
  async callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, unknown>,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const text = (value: unknown) =>
      typeof value === 'string' && value.length <= 2048 ? value : undefined
    const outcome = await this.oidc.callback(
      provider,
      {
        code: text(query['code']),
        state: text(query['state']),
        error: text(query['error']),
      },
      req.cookies?.[OIDC_COOKIES.flow],
    )
    reply
      .header('Cache-Control', 'no-store')
      .clearCookie(OIDC_COOKIES.flow, clearOptions())
    if (outcome.kind === 'sign_in' && !outcome.app)
      reply.cookie(
        OIDC_COOKIES.step,
        outcome.stepToken,
        cookieOptions(OIDC_STEP_TTL_SECONDS),
      )
    await reply.redirect(landingOf(outcome), 302)
  }

  @Post('password')
  @HttpCode(200)
  @Throttle({ default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login } })
  @ApiOperation({
    summary: 'After an outside account, open the session with the password',
    description:
      'The password opens the data key (ADR 0012) and stands for the second step: no code is asked. Counted by the account’s lockout (#565). A passkey sign-in works instead.',
  })
  @ApiBody({ type: OidcPasswordDto })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiUnauthorizedResponse({
    description:
      'Wrong password, or the step expired or was used (sign in again).',
  })
  @ApiTooManyRequestsResponse()
  async password(
    @Body() body: OidcPasswordDto,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @RequestDoor() door: Door,
    @Headers('user-agent') userAgent?: string,
  ): Promise<void> {
    const step = this.oidc.readStep(
      body.step ?? req.cookies?.[OIDC_COOKIES.step],
      body.verifier,
    )
    const email = await this.oidc.emailOf(step.userId)
    if (this.signInFailures.proofRequired(addressBucket(req.ip), email))
      this.proofOfWork.require(body.proof)
    let user
    try {
      user = await this.auth.checkPassword({ email, password: body.password })
    } catch (error) {
      if (error instanceof SignInWaitException)
        void reply.header('Retry-After', String(error.retryAfterSeconds))
      if (error instanceof UnauthorizedException)
        this.signInFailures.record(addressBucket(req.ip), email)
      throw error
    }
    this.oidc.spendStep(step.jti)
    setSessionCookies(
      reply,
      await this.auth.createSession(user.id, {
        method: 'google',
        userAgent,
        door,
        dataKey: user.dataKey,
      }),
    )
    await reply
      .clearCookie(OIDC_COOKIES.step, clearOptions())
      .send({ success: true })
  }

  @Get('identities')
  @UseGuards(JwtGuard)
  @ApiCookieAuth('token')
  @ApiOperation({ summary: 'The outside accounts linked to this account' })
  @ApiOkResponse({ type: LinkedIdentityDto, isArray: true })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  identities(@CurrentUser() user: RequestUser): Promise<LinkedIdentityDto[]> {
    return this.links.list(user.sub)
  }

  @Delete(':provider')
  @HttpCode(204)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @ApiCookieAuth('token')
  @ApiParam({ name: 'provider', enum: ['google'] })
  @ApiOperation({
    summary: 'Unlink an outside account',
    description: 'Needs a fresh session. The password and passkeys stay.',
  })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  @ApiNotFoundResponse({ description: 'Not linked.' })
  async unlink(
    @Param('provider') provider: string,
    @CurrentUser() user: RequestUser,
  ): Promise<void> {
    await this.links.unlink(user.sub, this.oidc.provider(provider).id)
  }
}
