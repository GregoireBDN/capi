import type { Logger } from '@nestjs/common'
import { and, eq, gt, isNull } from 'drizzle-orm'
import type { AccessTokenScope } from '#/auth/access-tokens/access-tokens.schema'
import { hashAccessToken } from '#/auth/access-tokens/access-tokens.service'
import { openForToken, wrapForToken } from '#/common/encryption/user-keys'
import type { DatabaseService } from '#/database/database.service'
import {
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_ACCESS_TOKEN_TTL_SECONDS,
  OAUTH_CODE_PATTERN,
  OAUTH_GRANT_MAX_LIFETIME_MS,
  OAUTH_REFRESH_REUSE_GRACE_MS,
  OAUTH_REFRESH_TOKEN_PATTERN,
  OAUTH_REFRESH_TOKEN_PREFIX,
  OAUTH_REFRESH_TOKEN_TTL_MS,
  PKCE_VERIFIER_PATTERN,
} from './oauth.constants'
import {
  oauthAuthorizationCodesTable,
  oauthClientsTable,
  oauthGrantsTable,
  oauthTokensTable,
} from './oauth.schema'
import {
  OAuthError,
  type OAuthTokenResponse,
  s256,
  safeEqual,
  scopeString,
  secret,
  type Tx,
} from './oauth-shared'

/** The grant a token pair belongs to. */
interface TokenGrant {
  id: string
  userId: string
  scope: AccessTokenScope
  expiresAt: Date
}

interface CodeExchange {
  code: string
  redirect_uri: string
  client_id: string
  code_verifier: string
  resource?: string
}

interface RefreshRequest {
  refresh_token: string
  client_id: string
  scope?: string
  resource?: string
}

export interface OAuthGrantsDeps {
  database: DatabaseService
  /** The OAuth service's logger (no code or token ever). */
  logger: Logger
  /** RFC 8707: the resource asked is the MCP endpoint, or `fail()`. */
  checkResource: (resource: string | undefined, fail: () => never) => string
}

const unknownResource = (): never => {
  throw new OAuthError('invalid_target', 'Unknown resource')
}

/**
 * A new access and refresh token for the grant. `dataKey` (#748): the
 * user's data key, from the code or the spent refresh token; each new
 * token keeps a copy wrapped by itself.
 */
export async function issueTokens(
  tx: Tx,
  grant: TokenGrant,
  { now, dataKey }: { now: Date; dataKey: Buffer | null },
): Promise<OAuthTokenResponse> {
  const accessToken = secret(OAUTH_ACCESS_TOKEN_PREFIX)
  const refreshToken = secret(OAUTH_REFRESH_TOKEN_PREFIX)
  const accessExpiry = Math.min(
    now.getTime() + OAUTH_ACCESS_TOKEN_TTL_SECONDS * 1000,
    grant.expiresAt.getTime(),
  )
  const wrap = (token: string) =>
    dataKey ? wrapForToken(dataKey, token, grant.userId) : null
  await tx.insert(oauthTokensTable).values([
    {
      grantId: grant.id,
      kind: 'access',
      tokenHash: hashAccessToken(accessToken),
      expiresAt: new Date(accessExpiry),
      createdAt: now,
      dataKey: wrap(accessToken),
    },
    {
      grantId: grant.id,
      kind: 'refresh',
      tokenHash: hashAccessToken(refreshToken),
      dataKey: wrap(refreshToken),
      expiresAt: new Date(
        Math.min(
          now.getTime() + OAUTH_REFRESH_TOKEN_TTL_MS,
          grant.expiresAt.getTime(),
        ),
      ),
      createdAt: now,
    },
  ])
  return {
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: Math.max(1, Math.floor((accessExpiry - now.getTime()) / 1000)),
    refresh_token: refreshToken,
    scope: scopeString(grant.scope),
  }
}

/**
 * The token endpoint's two grants: authorization code + PKCE, and rotating
 * refresh tokens with reuse detection (#973: split out of
 * `oauth.service.ts`).
 */
export class OAuthGrants {
  constructor(private readonly deps: OAuthGrantsDeps) {}

  private get db() {
    return this.deps.database.db
  }

  async exchangeCode(
    input: CodeExchange,
    now: Date,
  ): Promise<OAuthTokenResponse> {
    const invalid = () =>
      new OAuthError('invalid_grant', 'Invalid authorization code')
    if (!OAUTH_CODE_PATTERN.test(input.code)) throw invalid()
    const codeHash = hashAccessToken(input.code)

    const code = await this.spendCode(codeHash, now)
    if (!code) {
      await this.codeReplayed(codeHash, now)
      throw invalid()
    }

    const [client] = await this.db
      .select()
      .from(oauthClientsTable)
      .where(eq(oauthClientsTable.id, code.clientId))
      .limit(1)
    if (
      code.expiresAt <= now ||
      !client ||
      client.clientId !== input.client_id ||
      code.redirectUri !== input.redirect_uri ||
      !PKCE_VERIFIER_PATTERN.test(input.code_verifier) ||
      !safeEqual(s256(input.code_verifier), code.codeChallenge)
    ) {
      throw invalid()
    }
    this.deps.checkResource(input.resource, unknownResource)

    return this.db.transaction(async (tx) => {
      const [grant] = await tx
        .insert(oauthGrantsTable)
        .values({
          userId: code.userId,
          clientId: code.clientId,
          scope: code.scope,
          resource: code.resource,
          expiresAt: new Date(now.getTime() + OAUTH_GRANT_MAX_LIFETIME_MS),
          createdAt: now,
        })
        .returning()
      await tx
        .update(oauthAuthorizationCodesTable)
        .set({ grantId: grant.id })
        .where(eq(oauthAuthorizationCodesTable.id, code.id))
      return issueTokens(tx, grant, {
        now,
        dataKey: openForToken(code.dataKey, input.code, code.userId),
      })
    })
  }

  /**
   * Consumed whatever happens next: a code is tried once. Its copy of the
   * data key is read first: using the code drops it (#748).
   */
  private spendCode(codeHash: string, now: Date) {
    return this.db.transaction(async (tx) => {
      const [unused] = await tx
        .select({
          id: oauthAuthorizationCodesTable.id,
          dataKey: oauthAuthorizationCodesTable.dataKey,
        })
        .from(oauthAuthorizationCodesTable)
        .where(
          and(
            eq(oauthAuthorizationCodesTable.codeHash, codeHash),
            isNull(oauthAuthorizationCodesTable.usedAt),
          ),
        )
        .for('update')
      if (!unused) return null
      const [used] = await tx
        .update(oauthAuthorizationCodesTable)
        .set({ usedAt: now })
        .where(eq(oauthAuthorizationCodesTable.id, unused.id))
        .returning()
      return { ...used, dataKey: unused.dataKey }
    })
  }

  /** A used code presented again revokes the grant it made. */
  private async codeReplayed(codeHash: string, now: Date): Promise<void> {
    const [replayed] = await this.db
      .select({ grantId: oauthAuthorizationCodesTable.grantId })
      .from(oauthAuthorizationCodesTable)
      .where(eq(oauthAuthorizationCodesTable.codeHash, codeHash))
      .limit(1)
    if (replayed?.grantId) {
      await this.revokeGrantTokens(replayed.grantId, now)
      this.deps.logger.warn('OAuth authorization code replayed: grant revoked')
    }
  }

  async refresh(input: RefreshRequest, now: Date): Promise<OAuthTokenResponse> {
    const invalid = () =>
      new OAuthError('invalid_grant', 'Invalid refresh token')
    if (!OAUTH_REFRESH_TOKEN_PATTERN.test(input.refresh_token)) throw invalid()
    const tokenHash = hashAccessToken(input.refresh_token)

    const spent = await this.spendRefreshToken(tokenHash, now)
    if (!spent) {
      await this.refreshReused(tokenHash, now)
      throw invalid()
    }

    const [row] = await this.db
      .select({ grant: oauthGrantsTable, clientId: oauthClientsTable.clientId })
      .from(oauthGrantsTable)
      .innerJoin(
        oauthClientsTable,
        eq(oauthClientsTable.id, oauthGrantsTable.clientId),
      )
      .where(eq(oauthGrantsTable.id, spent.grantId))
      .limit(1)
    if (
      !row ||
      row.grant.revokedAt ||
      row.grant.expiresAt <= now ||
      row.clientId !== input.client_id
    ) {
      throw invalid()
    }
    const asked = (input.scope ?? '').split(' ').filter(Boolean)
    if (
      asked.some((scope) => scope !== 'read' && scope !== 'write') ||
      (asked.includes('write') && row.grant.scope !== 'write')
    ) {
      throw new OAuthError('invalid_scope', 'Scope beyond the approved one')
    }
    this.deps.checkResource(input.resource, unknownResource)
    const dataKey = openForToken(
      spent.dataKey,
      input.refresh_token,
      row.grant.userId,
    )
    return this.db.transaction((tx) =>
      issueTokens(tx, row.grant, { now, dataKey }),
    )
  }

  /**
   * Rotation: only one request can spend a refresh token. Its copy of the
   * data key is read first: rotating it drops it (#748).
   */
  private spendRefreshToken(tokenHash: string, now: Date) {
    return this.db.transaction(async (tx) => {
      const [live] = await tx
        .select({
          id: oauthTokensTable.id,
          grantId: oauthTokensTable.grantId,
          dataKey: oauthTokensTable.dataKey,
        })
        .from(oauthTokensTable)
        .where(
          and(
            eq(oauthTokensTable.tokenHash, tokenHash),
            eq(oauthTokensTable.kind, 'refresh'),
            isNull(oauthTokensTable.revokedAt),
            gt(oauthTokensTable.expiresAt, now),
          ),
        )
        .for('update')
      if (!live) return null
      await tx
        .update(oauthTokensTable)
        .set({ rotatedAt: now, revokedAt: now })
        .where(eq(oauthTokensTable.id, live.id))
      return live
    })
  }

  /**
   * A rotated refresh token used again, outside the grace of two racing
   * requests, revokes its grant.
   */
  private async refreshReused(tokenHash: string, now: Date): Promise<void> {
    const [known] = await this.db
      .select({
        grantId: oauthTokensTable.grantId,
        rotatedAt: oauthTokensTable.rotatedAt,
      })
      .from(oauthTokensTable)
      .where(
        and(
          eq(oauthTokensTable.tokenHash, tokenHash),
          eq(oauthTokensTable.kind, 'refresh'),
        ),
      )
      .limit(1)
    const racing =
      known?.rotatedAt &&
      now.getTime() - known.rotatedAt.getTime() < OAUTH_REFRESH_REUSE_GRACE_MS
    if (known?.rotatedAt && !racing) {
      await this.revokeGrantTokens(known.grantId, now)
      this.deps.logger.warn('OAuth refresh token reused: grant revoked')
    }
  }

  /** Revokes a grant and every token it issued. */
  async revokeGrantTokens(grantId: string, now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(oauthGrantsTable)
        .set({ revokedAt: now })
        .where(
          and(
            eq(oauthGrantsTable.id, grantId),
            isNull(oauthGrantsTable.revokedAt),
          ),
        )
      await tx
        .update(oauthTokensTable)
        .set({ revokedAt: now })
        .where(
          and(
            eq(oauthTokensTable.grantId, grantId),
            isNull(oauthTokensTable.revokedAt),
          ),
        )
    })
  }
}
