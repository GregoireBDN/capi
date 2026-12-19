import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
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
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { UserKeysService } from '#/auth/keys/user-keys.service'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { AuthService } from '#/auth/auth.service'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import type { RequestUser } from '#/auth/request-user'
import {
  readKeyCookie,
  readRefreshCookie,
  setSessionCookies,
} from '#/auth/session-cookies'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import {
  AuthenticatePasskeyDto,
  PasskeyDto,
  RegisterPasskeyDto,
  RenamePasskeyDto,
  WEBAUTHN_OPTIONS_SCHEMA,
} from './dto/passkey.dto'
import { PasskeysService } from './passkeys.service'
import { SecondFactorService } from '#/auth/second-factor/second-factor.service'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import type { Edge } from '#/common/http/edge'
import { RequestEdge } from '#/auth/request-edge.decorator'

const OPTIONS_THROTTLE = {
  default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.passkeyOptions },
}
const VERIFY_THROTTLE = {
  default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.passkeyVerify },
}

/**
 * Passkeys (WebAuthn). Sign-in (`authentication/*`) is public and issues the
 * same session as a password login. Everything else needs the session: a
 * personal access token can never list, add, rename or revoke a passkey.
 */
@ApiTags('Passkeys')
@TokenAccess('none')
@WithoutOwnerScope()
@Controller('auth/passkeys')
export class PasskeysController {
  constructor(
    private readonly passkeys: PasskeysService,
    private readonly auth: AuthService,
    private readonly keys: UserKeysService,
    private readonly secondFactor: SecondFactorService,
  ) {}

  @Post('authentication/options')
  @HttpCode(200)
  @Throttle(OPTIONS_THROTTLE)
  @ApiOperation({
    summary: 'Start a passkey sign-in (discoverable credential)',
  })
  @ApiOkResponse({ schema: WEBAUTHN_OPTIONS_SCHEMA })
  @ApiTooManyRequestsResponse()
  authenticationOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
    return this.passkeys.authenticationOptions()
  }

  @Post('authentication/verify')
  @HttpCode(200)
  @Throttle(VERIFY_THROTTLE)
  @ApiOperation({
    summary: 'Sign in with a passkey',
    description: 'Sets the same session cookies as a password login.',
  })
  @ApiBody({ type: AuthenticatePasskeyDto })
  @ApiOkResponse({ schema: { example: { success: true } } })
  @ApiUnauthorizedResponse({
    description:
      'Unknown, expired or used challenge; unknown or revoked passkey; failed verification.',
  })
  @ApiTooManyRequestsResponse()
  async authenticate(
    @Body() body: AuthenticatePasskeyDto,
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @RequestEdge() edge: Edge,
    @Headers('user-agent') userAgent?: string,
  ): Promise<void> {
    const { userId, passkeyId } = await this.passkeys.authenticateCredential(
      body.response,
    )
    // The PRF output, when the browser gave one, opens the data key (#745);
    // else the password of the same sign-in (Face ID as its second step,
    // #566) or a session of the same user that holds it hands it on (#789).
    const role = await this.keys.role(userId)
    const challengeKey = body.challenge
      ? this.keys.openGrant(
          userId,
          this.challengeDataKey(body.challenge),
          readKeyCookie(req),
          'challenge',
        )
      : null
    const dataKey =
      role === null
        ? null
        : await this.keys.openForPasskeySignIn(
            { id: userId, role },
            passkeyId,
            body.prf ? Buffer.from(body.prf, 'base64url') : undefined,
            {
              refreshToken: readRefreshCookie(req),
              secret: readKeyCookie(req),
              challengeKey,
            },
          )
    setSessionCookies(
      reply,
      await this.auth.createSession(userId, {
        method: 'passkey',
        userAgent,
        edge,
        dataKey,
      }),
    )
    await reply.send({ success: true })
  }

  /**
   * The wrapped key of the password step this Face ID completes. Never a
   * refusal: an expired step only means nothing is carried, and another
   * user's step does not open (the key is bound to its user).
   */
  private challengeDataKey(token: string): string | undefined {
    try {
      return this.secondFactor.challengeDataKey(token)
    } catch {
      return undefined
    }
  }

  @Get()
  @UseGuards(JwtGuard)
  @ApiCookieAuth('token')
  @ApiOperation({ summary: 'List the passkeys of the signed-in user' })
  @ApiOkResponse({ type: [PasskeyDto] })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({ description: 'Called with an access token.' })
  list(@CurrentUser() user: RequestUser): Promise<PasskeyDto[]> {
    return this.passkeys.list(user.sub)
  }

  @Post('registration/options')
  @HttpCode(200)
  @UseGuards(JwtGuard)
  @Throttle(OPTIONS_THROTTLE)
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Start adding a passkey',
    description:
      'Needs a fresh session: a password or passkey sign-in within the last 5 minutes.',
  })
  @ApiOkResponse({ schema: WEBAUTHN_OPTIONS_SCHEMA })
  @ApiBadRequestResponse({ description: 'Too many passkeys.' })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  @ApiTooManyRequestsResponse()
  registrationOptions(
    @CurrentUser() user: RequestUser,
  ): Promise<PublicKeyCredentialCreationOptionsJSON> {
    return this.passkeys.registrationOptions(user)
  }

  @Post('registration/verify')
  @UseGuards(JwtGuard)
  @Throttle(VERIFY_THROTTLE)
  @ApiCookieAuth('token')
  @ApiOperation({ summary: 'Save a new passkey (fresh session only)' })
  @ApiBody({ type: RegisterPasskeyDto })
  @ApiOkResponse({ type: PasskeyDto })
  @ApiBadRequestResponse({
    description:
      'Unknown, expired or used challenge; verification failed; already registered or too many.',
  })
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  @ApiTooManyRequestsResponse()
  async register(
    @CurrentUser() user: RequestUser,
    @Body() body: RegisterPasskeyDto,
    @Req() req: FastifyRequest,
  ): Promise<PasskeyDto> {
    const passkey = await this.passkeys.register(user, body.response, body.name)
    // Its PRF output, when the browser gave one at creation, lets the new
    // passkey open the data key this session holds (#745).
    if (body.prf) {
      const dataKey = await this.keys.sessionDataKey(
        user.sub,
        readRefreshCookie(req),
        readKeyCookie(req),
      )
      if (dataKey) {
        await this.keys.protectWithPasskey(
          user.sub,
          dataKey,
          passkey.id,
          Buffer.from(body.prf, 'base64url'),
        )
      }
    }
    return passkey
  }

  @Patch(':id')
  @UseGuards(JwtGuard)
  @ApiCookieAuth('token')
  @ApiOperation({ summary: 'Rename a passkey' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiBody({ type: RenamePasskeyDto })
  @ApiOkResponse({ type: PasskeyDto })
  @ApiNotFoundResponse()
  rename(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RenamePasskeyDto,
  ): Promise<PasskeyDto> {
    return this.passkeys.rename(user.sub, id, body.name)
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(JwtGuard, FreshAuthGuard)
  @ApiCookieAuth('token')
  @ApiOperation({
    summary: 'Revoke a passkey',
    description:
      'It can no longer sign in. The password always stays available. Needs a fresh session: a password or passkey sign-in within the last 5 minutes.',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse()
  @ApiUnauthorizedResponse()
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or called with an access token.',
  })
  async remove(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.passkeys.remove(user.sub, id)
  }
}
