import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import { and, eq, exists, notInArray, sql } from 'drizzle-orm'
import type { FastifyRequest } from 'fastify'
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { refreshTokensTable } from '#/auth/auth.schema'
import { ALLOW_UNVERIFIED_EMAIL_KEY } from '#/auth/decorators/allow-unverified-email.decorator'
import { ACCESS_TOKEN_ERRORS } from '#/auth/access-tokens/access-tokens.constants'
import {
  type AuthenticatedAccessToken,
  AccessTokensService,
} from '#/auth/access-tokens/access-tokens.service'
import {
  TOKEN_ACCESS_KEY,
  type TokenAccessLevel,
} from '#/auth/access-tokens/token-access.decorator'
import { OAUTH_ACCESS_TOKEN_PREFIX } from '#/auth/oauth/oauth.constants'
import { OAuthService } from '#/auth/oauth/oauth.service'
import { examplePassHolds } from '#/auth/example-pass'
import { readAccessCookie, readExampleCookie } from '#/auth/session-cookies'
import { admitAdmin } from '#/auth/admin-door'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import type { RequestAccessToken } from '#/auth/request-user'
import '#/auth/request-user'
import { readBearerToken } from '#/common/http/bearer'

export { readBearerToken }

const READ_METHODS = new Set(['GET', 'HEAD'])

/**
 * Whether the session (refresh-token family) has ended: one of its tokens
 * was revoked for another reason than its own renewal (`rotated`, or
 * `superseded` for an unused sibling). Rows revoked before #292 carry no
 * reason and are read as renewed, like `rotateRevoked` does. A family whose
 * last token merely expired is not ended here: its access JWT expires first.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** A signed `sid` is always a family id; anything else is refused (401). */
function readSid(sid: unknown): string {
  if (typeof sid !== 'string' || !UUID.test(sid))
    throw new UnauthorizedException()
  return sid
}

function sessionEnded(db: DatabaseService['db'], sessionId: string) {
  return sql<boolean>`${exists(
    db
      .select({ one: sql`1` })
      .from(refreshTokensTable)
      .where(
        and(
          eq(refreshTokensTable.familyId, sessionId),
          eq(refreshTokensTable.userId, usersTable.id),
          notInArray(refreshTokensTable.revokedReason, [
            'rotated',
            'superseded',
          ]),
        ),
      ),
  )}`
}

/**
 * Authenticates a request with either:
 * - the `token` session cookie (access JWT), which may call every guarded route;
 * - a personal access token in `Authorization: Bearer`, limited by its scope and
 *   by the route's `@TokenAccess()` level (GET/HEAD: `read`, others: `none`);
 * - an OAuth access token of the remote MCP connection (`fin_oat_`, #78),
 *   limited exactly like a personal access token of the same scope, and
 *   refused outright while `REMOTE_MCP_ENABLED` is off.
 *
 * A browser or phone that holds the example pass (#1538, « Voir un exemple »)
 * is answered from the example account instead of its session's, and only
 * where a read token would be: nothing is written while looking.
 *
 * When an `Authorization` header is present it is the only credential looked
 * at: an invalid token is rejected even if a session cookie is also sent.
 * Attaches `{ sub: userId }` to `request.user` (read it with `@CurrentUser()`),
 * and `request.accessToken` for token requests (audited after the response).
 */
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokensService,
    // Absent in specs that build JwtGuard alone: OAuth tokens are then refused.
    @Optional() private readonly oauth?: OAuthService,
    // Absent in specs that build JwtGuard alone: no account check.
    @Optional() private readonly database?: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>()
    await this.authenticate(context, request)
    await this.refuseUnusableAccount(
      context,
      request,
      request.user?.sub,
      request.user?.sessionId,
    )
    return true
  }

  /**
   * A deleted (#734) or suspended (#560) account is refused at once, not when
   * its access JWT expires: its tokens are gone or revoked by the database,
   * and this one lookup by primary key covers the JWT still in the browser.
   * An account whose email is not verified yet reaches only the routes marked
   * `@AllowUnverifiedEmail()` (#567): no data before the address is proved.
   * The admin account is served on its own site only, never through the
   * public edge (`admin-door.ts`, #568, #1764).
   * An access JWT whose session (`sid`, its refresh-token family) has ended
   * is refused at once too (#829): logout, the sessions list, a password
   * reset or change, revoke-all and reuse detection all end the family, and
   * a stolen JWT must not outlive them by its 15 minutes. The same lookup
   * reads it, by the `refresh_tokens_family_id_idx` index.
   */
  private async refuseUnusableAccount(
    context: ExecutionContext,
    request: FastifyRequest,
    userId: string | undefined,
    sessionId: string | undefined,
  ): Promise<void> {
    if (!userId || !this.database) return
    const [user] = await this.database.db
      .select({
        disabledAt: usersTable.disabledAt,
        emailVerifiedAt: usersTable.emailVerifiedAt,
        role: usersTable.role,
        adminSiteOpenedAt: usersTable.adminSiteOpenedAt,
        sessionEnded: sessionId
          ? sessionEnded(this.database.db, sessionId)
          : sql<boolean>`false`,
      })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1)
    if (!user) throw new UnauthorizedException()
    // The same answer as an expired JWT: the web tries a refresh, refused.
    if (user.sessionEnded) throw new UnauthorizedException()
    if (user.disabledAt)
      throw new UnauthorizedException(AUTH_ERRORS.ACCOUNT_SUSPENDED)
    if (user.role === 'admin')
      await admitAdmin(
        this.database.db,
        { id: userId, adminSiteOpenedAt: user.adminSiteOpenedAt },
        request,
      )
    if (
      !user.emailVerifiedAt &&
      !this.reflector.getAllAndOverride<boolean | undefined>(
        ALLOW_UNVERIFIED_EMAIL_KEY,
        [context.getHandler(), context.getClass()],
      )
    )
      throw new ForbiddenException(AUTH_ERRORS.EMAIL_NOT_VERIFIED)
  }

  private async authenticate(
    context: ExecutionContext,
    request: FastifyRequest,
  ): Promise<boolean> {
    const bearer = readBearerToken(request.headers?.authorization)
    if (bearer !== undefined)
      return this.authenticateToken(context, request, bearer)

    if (await this.authenticateExample(context, request)) return true

    const token = readAccessCookie(request)
    if (!token) throw new UnauthorizedException()
    try {
      const payload = this.jwt.verify<{
        sub: string
        sid?: unknown
        auth_time?: unknown
      }>(token)
      request.user = {
        sub: payload.sub,
        ...(typeof payload.auth_time === 'number'
          ? { authTime: payload.auth_time }
          : {}),
        ...(payload.sid === undefined
          ? {}
          : { sessionId: readSid(payload.sid) }),
      }
      return true
    } catch {
      throw new UnauthorizedException()
    }
  }

  /**
   * The example pass: the request reads the example account, if there is
   * one. Whatever a read token may not call is refused (403), so the pass
   * reaches no write, no session-only route and nobody's own rows.
   */
  private async authenticateExample(
    context: ExecutionContext,
    request: FastifyRequest,
  ): Promise<boolean> {
    if (!this.database || !examplePassHolds(readExampleCookie(request)))
      return false
    const [example] = await this.database.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.role, 'example'))
      .limit(1)
    if (!example) return false
    if (this.requiredLevel(context, request) !== 'read')
      throw new ForbiddenException(AUTH_ERRORS.EXAMPLE_READ_ONLY)
    request.user = { sub: example.id }
    request.example = true
    return true
  }

  /** What a token must be allowed to call this route (`@TokenAccess()`). */
  private requiredLevel(
    context: ExecutionContext,
    request: FastifyRequest,
  ): TokenAccessLevel {
    const declared = this.reflector.getAllAndOverride<
      TokenAccessLevel | undefined
    >(TOKEN_ACCESS_KEY, [context.getHandler(), context.getClass()])
    return declared ?? (READ_METHODS.has(request.method) ? 'read' : 'none')
  }

  private async authenticateToken(
    context: ExecutionContext,
    request: FastifyRequest,
    bearer: string,
  ): Promise<boolean> {
    const token = bearer ? await this.resolveBearer(bearer) : null
    if (!token) throw new UnauthorizedException(ACCESS_TOKEN_ERRORS.INVALID)

    // Set before the scope check so a refused call is audited too.
    request.accessToken = token.access

    const required = this.requiredLevel(context, request)
    if (required === 'none')
      throw new ForbiddenException(ACCESS_TOKEN_ERRORS.NOT_ALLOWED)
    // A capture key (#1017) reaches the capture route and nothing else, not
    // even a read; the capture route also takes a write token (Claude).
    if (token.scope === 'capture' && required !== 'capture')
      throw new ForbiddenException(ACCESS_TOKEN_ERRORS.CAPTURE_ONLY)
    if (required === 'capture' && token.scope === 'read')
      throw new ForbiddenException(ACCESS_TOKEN_ERRORS.INSUFFICIENT_SCOPE)
    if (required === 'write' && token.scope !== 'write') {
      throw new ForbiddenException(ACCESS_TOKEN_ERRORS.INSUFFICIENT_SCOPE)
    }

    request.user = { sub: token.userId }
    return true
  }

  private async resolveBearer(bearer: string): Promise<{
    userId: string
    scope: AuthenticatedAccessToken['scope']
    access: RequestAccessToken
  } | null> {
    if (bearer.startsWith(OAUTH_ACCESS_TOKEN_PREFIX)) {
      const token = (await this.oauth?.authenticate(bearer)) ?? null
      return token
        ? {
            userId: token.userId,
            scope: token.scope,
            access: {
              id: token.grantId,
              scope: token.scope,
              kind: 'oauth',
              expiresAt: token.expiresAt,
              wrappedKey: token.dataKey,
            },
          }
        : null
    }
    const token = await this.accessTokens.authenticate(bearer)
    return token
      ? {
          userId: token.userId,
          scope: token.scope,
          access: {
            id: token.id,
            scope: token.scope,
            wrappedKey: token.dataKey,
          },
        }
      : null
  }
}
