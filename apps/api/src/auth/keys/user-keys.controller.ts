import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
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
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger'
import { Throttle } from '@nestjs/throttler'
import type { PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/server'
import { eq } from 'drizzle-orm'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { TokenAccess } from '#/auth/access-tokens/token-access.decorator'
import { AuthService, SignInWaitException } from '#/auth/auth.service'
import { CurrentUser } from '#/auth/decorators/current-user.decorator'
import { FreshAuthGuard } from '#/auth/guards/fresh-auth.guard'
import { JwtGuard } from '#/auth/guards/jwt.guard'
import { WEBAUTHN_OPTIONS_SCHEMA } from '#/auth/passkeys/dto/passkey.dto'
import { PasskeysService } from '#/auth/passkeys/passkeys.service'
import type { RequestUser } from '#/auth/request-user'
import {
  readKeyCookie,
  readRefreshCookie,
  setKeyCookie,
} from '#/auth/session-cookies'
import { DatabaseService } from '#/database/database.service'
import { WithoutOwnerScope } from '#/database/request-scope/owner-scope.interceptor'
import { THROTTLE_LIMITS, THROTTLE_TTL } from '#/throttle.config'
import { usersTable } from '#/user/user.schema'
import {
  ProtectWithPasskeyDto,
  RecoveryKeyDto,
  UnlockUserKeyDto,
  UserKeyStatusDto,
} from './user-keys.dto'
import { USER_KEY_ERRORS, UserKeysService } from './user-keys.service'

const STRICT_THROTTLE = {
  default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.login },
}

/**
 * The signed-in user's data key (ADR 0011 B1, #745): whether the session
 * holds it, unlocking it, the recovery key, and letting a passkey open it.
 * Session only: an access token never reaches it (#748 gives tokens their
 * own copy). Never answers with a key, except the recovery key, once.
 */
@ApiTags('Auth')
@WithoutOwnerScope()
@Controller('auth/keys')
@UseGuards(JwtGuard)
@TokenAccess('none')
@ApiCookieAuth('token')
export class UserKeysController {
  constructor(
    private readonly keys: UserKeysService,
    private readonly passkeys: PasskeysService,
    private readonly db: DatabaseService,
    private readonly auth: AuthService,
  ) {}

  private sessionKey(user: RequestUser, req: FastifyRequest) {
    return this.keys.sessionDataKey(
      user.sub,
      readRefreshCookie(req),
      readKeyCookie(req),
    )
  }

  private async unlockedKey(user: RequestUser, req: FastifyRequest) {
    const dataKey = await this.sessionKey(user, req)
    if (!dataKey) throw new ForbiddenException(USER_KEY_ERRORS.LOCKED)
    return dataKey
  }

  @Get()
  @ApiOperation({
    summary: 'Whether the user has a data key and this session holds it',
  })
  @ApiOkResponse({ type: UserKeyStatusDto })
  @ApiUnauthorizedResponse()
  async status(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<UserKeyStatusDto> {
    return this.keys.status(user.sub, !!(await this.sessionKey(user, req)))
  }

  @Post('unlock')
  @HttpCode(200)
  @Throttle(STRICT_THROTTLE)
  @ApiOperation({
    summary: 'Open the data key for this session',
    description:
      'With the password (which also makes the key on a first use) or the recovery key, after a sign-in that could not open it (a passkey without PRF).',
  })
  @ApiBody({ type: UnlockUserKeyDto })
  @ApiOkResponse({ type: UserKeyStatusDto })
  @ApiBadRequestResponse({
    description: 'Wrong password or recovery key, or neither given.',
  })
  @ApiTooManyRequestsResponse({
    description:
      'Too many attempts from this IP, or too many wrong passwords for this account (the sign-in lockout, #827): try again after `Retry-After` seconds.',
  })
  async unlock(
    @CurrentUser() user: RequestUser,
    @Body() dto: UnlockUserKeyDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<UserKeyStatusDto> {
    let dataKey: Buffer | null = null
    if (dto.recoveryKey) {
      dataKey = await this.keys.openWithRecoveryKey(user.sub, dto.recoveryKey)
    } else if (dto.password) {
      // Under the sign-in lockout (#827): any session could guess here.
      let valid: boolean
      try {
        valid = await this.auth.checkCurrentPassword(user.sub, dto.password)
      } catch (error) {
        if (error instanceof SignInWaitException)
          void reply.header('Retry-After', String(error.retryAfterSeconds))
        throw error
      }
      if (!valid) throw new BadRequestException(USER_KEY_ERRORS.WRONG_PASSWORD)
      const [row] = await this.db.db
        .select({ role: usersTable.role })
        .from(usersTable)
        .where(eq(usersTable.id, user.sub))
      if (!row) throw new BadRequestException(USER_KEY_ERRORS.WRONG_PASSWORD)
      dataKey = await this.keys.openWithPassword(
        { id: user.sub, role: row.role },
        dto.password,
      )
      if (!dataKey) throw new BadRequestException(USER_KEY_ERRORS.NO_KEY)
    } else {
      throw new BadRequestException(USER_KEY_ERRORS.WRONG_PASSWORD)
    }
    const secret = await this.keys.grantToSession(
      user.sub,
      readRefreshCookie(req),
      dataKey,
    )
    if (secret) setKeyCookie(reply, secret)
    return this.keys.status(user.sub, !!secret)
  }

  @Post('recovery-key')
  @HttpCode(200)
  @UseGuards(FreshAuthGuard)
  @Throttle(STRICT_THROTTLE)
  @ApiOperation({
    summary: 'Make a new recovery key, shown once',
    description:
      'The previous one stops working. Needs a fresh session that holds the data key; the user then types it back (`recovery-key/confirm`).',
  })
  @ApiOkResponse({ type: RecoveryKeyDto })
  @ApiForbiddenResponse({
    description:
      'Recent authentication required, or the session does not hold the data key.',
  })
  @ApiTooManyRequestsResponse()
  async createRecoveryKey(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<RecoveryKeyDto> {
    const dataKey = await this.unlockedKey(user, req)
    return {
      recoveryKey: await this.keys.createRecoveryKey(user.sub, dataKey),
    }
  }

  @Post('recovery-key/confirm')
  @HttpCode(200)
  @Throttle(STRICT_THROTTLE)
  @ApiOperation({ summary: 'Type the recovery key back: it is kept' })
  @ApiBody({ type: RecoveryKeyDto })
  @ApiOkResponse({ type: UserKeyStatusDto })
  @ApiBadRequestResponse({ description: 'Wrong recovery key.' })
  @ApiTooManyRequestsResponse()
  async confirmRecoveryKey(
    @CurrentUser() user: RequestUser,
    @Body() dto: RecoveryKeyDto,
    @Req() req: FastifyRequest,
  ): Promise<UserKeyStatusDto> {
    await this.keys.confirmRecoveryKey(user.sub, dto.recoveryKey)
    return this.keys.status(user.sub, !!(await this.sessionKey(user, req)))
  }

  @Post('passkey/options')
  @HttpCode(200)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.passkeyOptions },
  })
  @ApiOperation({
    summary: 'Start letting a passkey open the data key',
    description:
      'A passkey check of the user’s own passkeys that do not open it yet, asking for their PRF output.',
  })
  @ApiOkResponse({ schema: WEBAUTHN_OPTIONS_SCHEMA })
  @ApiForbiddenResponse({
    description: 'The session does not hold the data key.',
  })
  @ApiBadRequestResponse({ description: 'Every passkey already opens it.' })
  async passkeyOptions(
    @CurrentUser() user: RequestUser,
    @Req() req: FastifyRequest,
  ): Promise<PublicKeyCredentialRequestOptionsJSON> {
    await this.unlockedKey(user, req)
    const allow = await this.keys.passkeysWithoutWrapper(user.sub)
    if (allow.length === 0) {
      throw new BadRequestException('Every passkey already opens the data key')
    }
    return this.passkeys.authenticationOptions(new Date(), {
      userId: user.sub,
      allow,
    })
  }

  @Post('passkey')
  @HttpCode(200)
  @Throttle({
    default: { ttl: THROTTLE_TTL, limit: THROTTLE_LIMITS.passkeyVerify },
  })
  @ApiOperation({
    summary: 'Let a passkey open the data key, from its PRF output',
  })
  @ApiBody({ type: ProtectWithPasskeyDto })
  @ApiOkResponse({ type: UserKeyStatusDto })
  @ApiBadRequestResponse({
    description: 'No PRF output: this browser or passkey cannot do it.',
  })
  @ApiForbiddenResponse({
    description: 'The session does not hold the data key.',
  })
  @ApiUnauthorizedResponse({ description: 'The passkey check failed.' })
  async protectWithPasskey(
    @CurrentUser() user: RequestUser,
    @Body() dto: ProtectWithPasskeyDto,
    @Req() req: FastifyRequest,
  ): Promise<UserKeyStatusDto> {
    const dataKey = await this.unlockedKey(user, req)
    const { passkeyId } = await this.passkeys.authenticateCredential(
      dto.response,
      new Date(),
      user.sub,
    )
    if (!dto.prf) {
      throw new BadRequestException('This passkey gives no PRF output')
    }
    await this.keys.protectWithPasskey(
      user.sub,
      dataKey,
      passkeyId,
      Buffer.from(dto.prf, 'base64url'),
    )
    return this.keys.status(user.sub, true)
  }
}
