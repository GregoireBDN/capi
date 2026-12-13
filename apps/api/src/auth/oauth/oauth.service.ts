import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { and, desc, eq, gt, isNull, lt, or } from 'drizzle-orm'
import { hashAccessToken } from '#/auth/access-tokens/access-tokens.service'
import { SecurityEvents } from '#/auth/security-events'
import { wrapForToken } from '#/common/encryption/user-keys'
import { DatabaseService } from '#/database/database.service'
import type {
  AuthorizationDetailsDto,
  AuthorizeRequestDto,
  OAuthAuditEntryDto,
  OAuthGrantDto,
} from './dto/oauth.dto'
import {
  OAUTH_ACCESS_TOKEN_PATTERN,
  OAUTH_AUDIT_RETENTION_DAYS,
  OAUTH_CLIENT_ID_PREFIX,
  OAUTH_CODE_PREFIX,
  OAUTH_CODE_TTL_MS,
  OAUTH_ERRORS,
  OAUTH_LAST_USED_RESOLUTION_MS,
  OAUTH_PRUNE_INTERVAL_MS,
  OAUTH_REFRESH_TOKEN_PATTERN,
  OAUTH_REGISTRATIONS_PER_MINUTE,
  OAUTH_STATE_MAX_LENGTH,
  PKCE_CHALLENGE_PATTERN,
} from './oauth.constants'
import {
  oauthAuditTable,
  oauthAuthorizationCodesTable,
  oauthClientsTable,
  oauthGrantsTable,
  oauthTokensTable,
} from './oauth.schema'
import {
  canonicalResource,
  REMOTE_MCP_CONFIG,
  type RemoteMcpConfig,
} from './remote-mcp.config'
import { checkRegistration, makeRoomForClient } from './oauth-clients'
import { OAuthGrants } from './oauth-grants'
import {
  type AuthenticatedOAuthToken,
  cleanClientName,
  OAuthError,
  type OAuthTokenResponse,
  type OAuthUse,
  secret,
  tokenRequestSchema,
  type ValidatedAuthorization,
} from './oauth-shared'

export {
  type AuthenticatedOAuthToken,
  cleanClientName,
  OAuthError,
  type OAuthTokenResponse,
  type OAuthUse,
  scopeString,
} from './oauth-shared'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * OAuth 2.1 authorization server for the remote MCP endpoint (#78, ADR 0003):
 * Dynamic Client Registration (public clients, allow-listed redirect URIs),
 * authorization code + PKCE S256, rotating refresh tokens with reuse
 * detection, revocation, and the validation of access tokens for `JwtGuard`.
 * Codes and tokens are stored as SHA-256 hashes and never logged.
 */
@Injectable()
export class OAuthService {
  private readonly logger = new Logger(OAuthService.name)
  private lastPruneAt = 0
  /** This minute's registrations, for the whole instance (#836). */
  private registrations = { minute: 0, count: 0 }
  /** The token endpoint's grants (code exchange, refresh rotation). */
  private readonly grants: OAuthGrants

  // Explicit @Inject: under tsx (the OpenAPI generator) the reflected type of
  // the first parameter came out undefined.
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(REMOTE_MCP_CONFIG) private readonly config: RemoteMcpConfig,
    @Optional()
    @Inject(SecurityEvents)
    private readonly security?: SecurityEvents,
  ) {
    this.grants = new OAuthGrants({
      database,
      logger: this.logger,
      checkResource: (resource, fail) => this.checkResource(resource, fail),
    })
  }

  private get db() {
    return this.database.db
  }

  get enabled(): boolean {
    return this.config.enabled
  }

  /** RFC 8414 authorization server metadata. */
  metadata() {
    const { issuer } = this.config
    return {
      issuer,
      authorization_endpoint: this.config.authorizationEndpoint,
      token_endpoint: `${issuer}/oauth/token`,
      registration_endpoint: `${issuer}/oauth/register`,
      revocation_endpoint: `${issuer}/oauth/revoke`,
      scopes_supported: ['read', 'write'],
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      revocation_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
    }
  }

  // --- Dynamic Client Registration (RFC 7591) -------------------------------

  async registerClient(body: unknown, now = new Date()) {
    const input = checkRegistration(body, this.config.redirectUris)
    this.countRegistration(now)
    await makeRoomForClient(this.db, now)
    const redirectUris = [...new Set(input.redirect_uris)]
    const [client] = await this.db
      .insert(oauthClientsTable)
      .values({
        clientId: secret(OAUTH_CLIENT_ID_PREFIX).slice(0, 40),
        clientName: cleanClientName(input.client_name),
        redirectUris,
        createdAt: now,
      })
      .returning()
    return {
      client_id: client.clientId,
      client_id_issued_at: Math.floor(now.getTime() / 1000),
      client_name: client.clientName,
      redirect_uris: client.redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }
  }

  /**
   * At most `OAUTH_REGISTRATIONS_PER_MINUTE` registrations a minute for the
   * whole instance (one API process), whatever the address: beyond, 429. The
   * refusal is logged with a count only, and counted by #570's monitoring as
   * a 429 (`rate_limited`).
   */
  private countRegistration(now: Date): void {
    const minute = Math.floor(now.getTime() / 60_000)
    if (this.registrations.minute !== minute) {
      this.registrations = { minute, count: 0 }
    }
    this.registrations.count += 1
    if (this.registrations.count <= OAUTH_REGISTRATIONS_PER_MINUTE) return
    if (this.registrations.count === OAUTH_REGISTRATIONS_PER_MINUTE + 1) {
      this.logger.warn(
        `OAuth registrations over the instance limit: ${OAUTH_REGISTRATIONS_PER_MINUTE} this minute`,
      )
    }
    throw new OAuthError(
      'temporarily_unavailable',
      'Too many registrations, try again later',
      429,
      60 - Math.floor((now.getTime() % 60_000) / 1000),
    )
  }

  // --- Authorization (consent page) -----------------------------------------

  private async validateAuthorization(
    params: AuthorizeRequestDto,
  ): Promise<ValidatedAuthorization> {
    const [client] = params.client_id
      ? await this.db
          .select()
          .from(oauthClientsTable)
          .where(eq(oauthClientsTable.clientId, params.client_id))
          .limit(1)
      : []
    if (!client) throw new BadRequestException(OAUTH_ERRORS.UNKNOWN_CLIENT)
    const redirectUri = params.redirect_uri
    if (
      !redirectUri ||
      !client.redirectUris.includes(redirectUri) ||
      !this.config.redirectUris.includes(redirectUri)
    ) {
      throw new BadRequestException(OAUTH_ERRORS.INVALID_REDIRECT_URI)
    }
    if (params.response_type !== 'code') {
      throw new BadRequestException(OAUTH_ERRORS.UNSUPPORTED_RESPONSE_TYPE)
    }
    if (
      params.code_challenge_method !== 'S256' ||
      !params.code_challenge ||
      !PKCE_CHALLENGE_PATTERN.test(params.code_challenge)
    ) {
      throw new BadRequestException(OAUTH_ERRORS.INVALID_PKCE)
    }
    const scopes = (params.scope ?? '').split(' ').filter(Boolean)
    if (!scopes.every((scope) => scope === 'read' || scope === 'write')) {
      throw new BadRequestException(OAUTH_ERRORS.INVALID_SCOPE)
    }
    if (
      params.state !== undefined &&
      params.state.length > OAUTH_STATE_MAX_LENGTH
    ) {
      throw new BadRequestException(OAUTH_ERRORS.INVALID_STATE)
    }
    return {
      client,
      redirectUri,
      requestedScope: scopes.includes('write') ? 'write' : 'read',
      state: params.state,
      resource: this.checkResource(params.resource, () => {
        throw new BadRequestException(OAUTH_ERRORS.INVALID_TARGET)
      }),
    }
  }

  /** RFC 8707: the only resource is the MCP endpoint; absent means it. */
  private checkResource(resource: string | undefined, fail: () => never) {
    if (resource === undefined) return this.config.resource
    return canonicalResource(resource) === this.config.resource
      ? this.config.resource
      : fail()
  }

  private redirect(
    redirectUri: string,
    params: Record<string, string | undefined>,
  ): string {
    const url = new URL(redirectUri)
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, value)
    }
    url.searchParams.set('iss', this.config.issuer)
    return url.href
  }

  async authorizationDetails(
    params: AuthorizeRequestDto,
  ): Promise<AuthorizationDetailsDto> {
    const request = await this.validateAuthorization(params)
    return {
      clientName: request.client.clientName,
      redirectHost: new URL(request.redirectUri).host,
      requestedScope: request.requestedScope,
    }
  }

  /** The owner approved: a single-use code bound to the PKCE challenge. */
  async approve(
    userId: string,
    params: AuthorizeRequestDto,
    allowWrite: boolean,
    now = new Date(),
    dataKey: Buffer | null = null,
  ): Promise<{ redirectTo: string }> {
    const request = await this.validateAuthorization(params)
    const code = secret(OAUTH_CODE_PREFIX)
    await this.db.insert(oauthAuthorizationCodesTable).values({
      codeHash: hashAccessToken(code),
      clientId: request.client.id,
      userId,
      redirectUri: request.redirectUri,
      // Checked against PKCE_CHALLENGE_PATTERN above.
      codeChallenge: params.code_challenge!,
      scope:
        allowWrite && request.requestedScope === 'write' ? 'write' : 'read',
      resource: request.resource,
      expiresAt: new Date(now.getTime() + OAUTH_CODE_TTL_MS),
      createdAt: now,
      // The session's data key (#748), handed to the grant's tokens.
      dataKey: dataKey ? wrapForToken(dataKey, code, userId) : null,
    })
    this.security?.emit(userId, { kind: 'connection_approved' })
    return {
      redirectTo: this.redirect(request.redirectUri, {
        code,
        state: request.state,
      }),
    }
  }

  async deny(params: AuthorizeRequestDto): Promise<{ redirectTo: string }> {
    const request = await this.validateAuthorization(params)
    return {
      redirectTo: this.redirect(request.redirectUri, {
        error: 'access_denied',
        error_description: 'The owner refused the connection',
        state: request.state,
      }),
    }
  }

  // --- Token endpoint ---------------------------------------------------------

  async token(body: unknown, now = new Date()): Promise<OAuthTokenResponse> {
    const grantType =
      body && typeof body === 'object'
        ? (body as Record<string, unknown>)['grant_type']
        : undefined
    if (grantType !== 'authorization_code' && grantType !== 'refresh_token') {
      throw new OAuthError(
        grantType === undefined ? 'invalid_request' : 'unsupported_grant_type',
        'grant_type must be authorization_code or refresh_token',
      )
    }
    const parsed = tokenRequestSchema.safeParse(body)
    if (!parsed.success) {
      throw new OAuthError('invalid_request', 'Missing or invalid parameters')
    }
    return parsed.data.grant_type === 'authorization_code'
      ? this.grants.exchangeCode(parsed.data, now)
      : this.grants.refresh(parsed.data, now)
  }

  // --- Revocation -------------------------------------------------------------

  /**
   * RFC 7009: always succeeds. A refresh token ends its whole grant; an access
   * token only itself. Tokens of another client are left alone.
   */
  async revokeToken(body: unknown, now = new Date()): Promise<void> {
    const input =
      body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
    const token = input['token']
    if (typeof token !== 'string') {
      throw new OAuthError('invalid_request', 'token is required')
    }
    if (
      !OAUTH_ACCESS_TOKEN_PATTERN.test(token) &&
      !OAUTH_REFRESH_TOKEN_PATTERN.test(token)
    ) {
      return
    }
    const [row] = await this.db
      .select({
        id: oauthTokensTable.id,
        kind: oauthTokensTable.kind,
        grantId: oauthTokensTable.grantId,
        clientId: oauthClientsTable.clientId,
      })
      .from(oauthTokensTable)
      .innerJoin(
        oauthGrantsTable,
        eq(oauthGrantsTable.id, oauthTokensTable.grantId),
      )
      .innerJoin(
        oauthClientsTable,
        eq(oauthClientsTable.id, oauthGrantsTable.clientId),
      )
      .where(eq(oauthTokensTable.tokenHash, hashAccessToken(token)))
      .limit(1)
    if (!row) return
    if (
      typeof input['client_id'] === 'string' &&
      input['client_id'] !== row.clientId
    ) {
      return
    }
    if (row.kind === 'refresh') {
      await this.grants.revokeGrantTokens(row.grantId, now)
    } else {
      await this.db
        .update(oauthTokensTable)
        .set({ revokedAt: now })
        .where(
          and(
            eq(oauthTokensTable.id, row.id),
            isNull(oauthTokensTable.revokedAt),
          ),
        )
    }
  }

  // --- Resource server side ----------------------------------------------------

  /**
   * Resolves an OAuth access token presented to the API, or null when remote
   * access is off, or the token is malformed, unknown, expired, revoked, of a
   * revoked or expired grant, or issued for another resource.
   */
  async authenticate(
    token: string,
    now = new Date(),
  ): Promise<AuthenticatedOAuthToken | null> {
    if (!this.config.enabled || !OAUTH_ACCESS_TOKEN_PATTERN.test(token)) {
      return null
    }
    const [row] = await this.db
      .select({
        grantId: oauthGrantsTable.id,
        userId: oauthGrantsTable.userId,
        scope: oauthGrantsTable.scope,
        expiresAt: oauthTokensTable.expiresAt,
        lastUsedAt: oauthGrantsTable.lastUsedAt,
        dataKey: oauthTokensTable.dataKey,
      })
      .from(oauthTokensTable)
      .innerJoin(
        oauthGrantsTable,
        eq(oauthGrantsTable.id, oauthTokensTable.grantId),
      )
      .where(
        and(
          eq(oauthTokensTable.tokenHash, hashAccessToken(token)),
          eq(oauthTokensTable.kind, 'access'),
          isNull(oauthTokensTable.revokedAt),
          gt(oauthTokensTable.expiresAt, now),
          isNull(oauthGrantsTable.revokedAt),
          gt(oauthGrantsTable.expiresAt, now),
          eq(oauthGrantsTable.resource, this.config.resource),
        ),
      )
      .limit(1)
    if (!row) return null
    if (
      !row.lastUsedAt ||
      now.getTime() - row.lastUsedAt.getTime() >= OAUTH_LAST_USED_RESOLUTION_MS
    ) {
      await this.db
        .update(oauthGrantsTable)
        .set({ lastUsedAt: now })
        .where(eq(oauthGrantsTable.id, row.grantId))
    }
    return {
      grantId: row.grantId,
      userId: row.userId,
      scope: row.scope,
      expiresAt: row.expiresAt,
      dataKey: row.dataKey,
    }
  }

  // --- Owner's view (profile page) --------------------------------------------

  async listGrants(userId: string, now = new Date()): Promise<OAuthGrantDto[]> {
    const rows = await this.db
      .select({ grant: oauthGrantsTable, client: oauthClientsTable })
      .from(oauthGrantsTable)
      .innerJoin(
        oauthClientsTable,
        eq(oauthClientsTable.id, oauthGrantsTable.clientId),
      )
      .where(
        and(
          eq(oauthGrantsTable.userId, userId),
          isNull(oauthGrantsTable.revokedAt),
          gt(oauthGrantsTable.expiresAt, now),
        ),
      )
      .orderBy(desc(oauthGrantsTable.createdAt))
    return rows.map(({ grant, client }) => ({
      id: grant.id,
      clientName: client.clientName,
      redirectHost: client.redirectUris[0]
        ? new URL(client.redirectUris[0]).host
        : '',
      scope: grant.scope,
      createdAt: grant.createdAt.toISOString(),
      lastUsedAt: grant.lastUsedAt?.toISOString() ?? null,
      expiresAt: grant.expiresAt.toISOString(),
    }))
  }

  async revokeGrant(
    userId: string,
    id: string,
    now = new Date(),
  ): Promise<void> {
    const [grant] = await this.db
      .select({ id: oauthGrantsTable.id })
      .from(oauthGrantsTable)
      .where(
        and(
          eq(oauthGrantsTable.id, id),
          eq(oauthGrantsTable.userId, userId),
          isNull(oauthGrantsTable.revokedAt),
        ),
      )
      .limit(1)
    if (!grant) throw new NotFoundException(OAUTH_ERRORS.GRANT_NOT_FOUND)
    await this.grants.revokeGrantTokens(grant.id, now)
  }

  /** Appends an audit row; prunes old audit rows, codes and tokens now and then. */
  async recordUse(use: OAuthUse, now = new Date()): Promise<void> {
    await this.db.insert(oauthAuditTable).values({ ...use, createdAt: now })
    if (now.getTime() - this.lastPruneAt < OAUTH_PRUNE_INTERVAL_MS) return
    this.lastPruneAt = now.getTime()
    const auditCutoff = new Date(
      now.getTime() - OAUTH_AUDIT_RETENTION_DAYS * DAY_MS,
    )
    const expiredCutoff = new Date(now.getTime() - DAY_MS)
    try {
      await this.db
        .delete(oauthAuditTable)
        .where(lt(oauthAuditTable.createdAt, auditCutoff))
      await this.db
        .delete(oauthAuthorizationCodesTable)
        .where(lt(oauthAuthorizationCodesTable.expiresAt, expiredCutoff))
      await this.db
        .delete(oauthTokensTable)
        .where(
          or(
            lt(oauthTokensTable.expiresAt, expiredCutoff),
            lt(oauthTokensTable.revokedAt, expiredCutoff),
          ),
        )
    } catch (error) {
      this.logger.warn(
        `Pruning OAuth rows failed: ${error instanceof Error ? error.name : 'unknown error'}`,
      )
    }
  }

  async audit(userId: string, limit: number): Promise<OAuthAuditEntryDto[]> {
    const rows = await this.db
      .select({
        id: oauthAuditTable.id,
        grantId: oauthAuditTable.grantId,
        clientName: oauthClientsTable.clientName,
        method: oauthAuditTable.method,
        route: oauthAuditTable.route,
        statusCode: oauthAuditTable.statusCode,
        createdAt: oauthAuditTable.createdAt,
      })
      .from(oauthAuditTable)
      .innerJoin(
        oauthGrantsTable,
        eq(oauthGrantsTable.id, oauthAuditTable.grantId),
      )
      .innerJoin(
        oauthClientsTable,
        eq(oauthClientsTable.id, oauthGrantsTable.clientId),
      )
      .where(eq(oauthGrantsTable.userId, userId))
      .orderBy(desc(oauthAuditTable.createdAt), desc(oauthAuditTable.id))
      .limit(limit)
    return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
    }))
  }
}
