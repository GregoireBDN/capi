import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { and, eq } from 'drizzle-orm'
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto'
import { SecurityEvents } from '#/auth/security-events'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/user/user.schema'
import { DRIVE_FILE_SCOPE, DriveGrants } from './drive-grants'
import { IdTokenError, IdTokenVerifier } from './id-token'
import { type OidcProvider, userIdentitiesTable } from './oidc.schema'
import {
  OIDC_FETCH,
  OIDC_PROVIDERS_CONFIG,
  type OidcFetch,
  type OidcProviderConfig,
  type OidcProvidersConfig,
} from './providers'

/** How long the trip to the provider may take, in seconds. */
export const OIDC_FLOW_TTL_SECONDS = 10 * 60
/** How long the « Ouvrir mes données » step waits after the provider (#566's step). */
export const OIDC_STEP_TTL_SECONDS = 5 * 60

/** What the browser keeps (signed, httpOnly) while it is at the provider. */
interface FlowClaims {
  purpose: 'oidc_flow'
  provider: OidcProvider
  /**
   * `sign_in` from /auth; `link` from Réglages › Sécurité (then `uid`);
   * `drive` from an import screen (then `uid` and `back`, #898).
   */
  intent: OidcIntent
  uid?: string
  /** `drive`: the app page to come back to. */
  back?: string
  state: string
  nonce: string
  verifier: string
}

/** Signed in at the provider: the account, waiting for its data key (ADR 0012). */
interface StepClaims {
  purpose: 'oidc_step'
  sub: string
  provider: OidcProvider
  jti: string
}

export type OidcIntent = 'sign_in' | 'link' | 'drive'

export type CallbackOutcome =
  | { kind: 'sign_in'; userId: string; stepToken: string }
  | { kind: 'linked' }
  /** An outside account linked to no Capi account: nothing said about emails. */
  | { kind: 'unknown' }
  /** Linking an outside account another Capi account already has. */
  | { kind: 'taken' }
  /** Drive opened to the files the person picks, for about an hour (#898). */
  | { kind: 'drive'; back: string }
  /** Cancelled at the provider, expired, replayed or refused. */
  | { kind: 'failed'; intent: OidcIntent; back?: string }

/** An outcome, and the provider the browser comes back from (its landing). */
export type CallbackResult = CallbackOutcome & { provider: OidcProvider }

export interface LinkedIdentity {
  provider: OidcProvider
  linkedAt: Date
  lastUsedAt: Date | null
}

function randomToken(): string {
  return randomBytes(32).toString('base64url')
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/** Postgres' unique violation, with the constraint it broke. */
function uniqueViolation(error: unknown): string | null {
  let cause: unknown = error
  for (let depth = 0; cause && depth < 4; depth++) {
    const record = cause as {
      code?: string
      constraint_name?: string
      constraint?: string
      cause?: unknown
    }
    if (record.code === '23505')
      return record.constraint_name ?? record.constraint ?? ''
    cause = record.cause
  }
  return null
}

/**
 * Sign in with an outside account, OpenID Connect (#896, ADR 0012):
 * authorization code + PKCE (S256) + `state` + `nonce`, server-side, scope
 * `openid` only. The provider proves who is there, never more: it signs in
 * to an account linked beforehand (by the provider's `sub`, kept as a keyed
 * hash), and the data key still opens by Face ID or the password. Nothing
 * of the provider is logged but a fixed reason.
 */
@Injectable()
export class OidcService {
  private readonly logger = new Logger(OidcService.name)
  private readonly verifier: IdTokenVerifier
  /** `state`s and steps already used (one API instance), until they expire. */
  private readonly spent = new Map<string, number>()

  constructor(
    @Inject(DatabaseService) private readonly db: DatabaseService,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(OIDC_PROVIDERS_CONFIG)
    private readonly providers: OidcProvidersConfig,
    @Inject(OIDC_FETCH) private readonly fetchFn: OidcFetch,
    @Inject(DriveGrants) private readonly driveGrants: DriveGrants,
    @Optional()
    @Inject(SecurityEvents)
    private readonly security?: SecurityEvents,
  ) {
    this.verifier = new IdTokenVerifier(fetchFn)
  }

  /** The providers turned on (the web shows their buttons). */
  enabled(): OidcProvider[] {
    return Object.keys(this.providers) as OidcProvider[]
  }

  provider(id: string): OidcProviderConfig {
    const config = (this.providers as Record<string, OidcProviderConfig>)[id]
    if (!config) throw new NotFoundException()
    return config
  }

  redirectUri(provider: OidcProvider): string {
    return `${new URL(env.APP_URL).origin}/api/auth/oidc/${provider}/callback`
  }

  /**
   * The provider's sign-in page for this browser, and the signed cookie
   * that holds what the callback checks: the `state`, the `nonce` and the
   * PKCE verifier (never sent to the provider, only its hash).
   */
  start(
    id: string,
    intent: OidcIntent,
    userId?: string,
    back?: string,
  ): { url: string; flow: string } {
    const provider = this.provider(id)
    const drive = intent === 'drive'
    const claims: FlowClaims = {
      purpose: 'oidc_flow',
      provider: provider.id,
      intent,
      ...(userId ? { uid: userId } : {}),
      ...(back ? { back } : {}),
      state: randomToken(),
      nonce: randomToken(),
      verifier: randomToken(),
    }
    const url = new URL(provider.authorizationEndpoint)
    url.search = new URLSearchParams({
      client_id: provider.clientId,
      redirect_uri: this.redirectUri(provider.id),
      response_type: 'code',
      state: claims.state,
      ...(provider.pkce
        ? {
            code_challenge: createHash('sha256')
              .update(claims.verifier)
              .digest('base64url'),
            code_challenge_method: 'S256',
          }
        : {}),
      ...(drive
        ? {
            // Drive (#898): only the files the person picks, asked apart
            // from the sign-in, no refresh token (`online`).
            scope: DRIVE_FILE_SCOPE,
            include_granted_scopes: 'true',
            access_type: 'online',
          }
        : {
            ...(provider.scope ? { scope: provider.scope } : {}),
            nonce: claims.nonce,
            ...provider.authorizationParams,
          }),
    }).toString()
    const flow = this.jwt.sign(claims, {
      secret: `${env.JWT_SECRET}:oidc_flow`,
      expiresIn: OIDC_FLOW_TTL_SECONDS,
    })
    return { url: url.toString(), flow }
  }

  /**
   * Back from the provider. The flow cookie must be this browser's, for
   * this provider, with the same `state`, used once; then the code is
   * traded with the PKCE verifier and the ID token checked (signature,
   * issuer, audience, expiry, `nonce`, verified email).
   */
  async callback(
    id: string,
    query: { code?: string; state?: string; error?: string },
    flowCookie: string | undefined,
  ): Promise<CallbackResult> {
    const provider = this.provider(id)
    return {
      ...(await this.outcome(provider, query, flowCookie)),
      provider: provider.id,
    }
  }

  private async outcome(
    provider: OidcProviderConfig,
    query: { code?: string; state?: string; error?: string },
    flowCookie: string | undefined,
  ): Promise<CallbackOutcome> {
    const flow = this.readFlow(flowCookie)
    if (!flow || flow.provider !== provider.id)
      return this.failed('flow', 'sign_in')
    const intent = flow.intent
    const back = flow.back
    if (!query.state || !sameText(query.state, flow.state))
      return this.failed('state', intent, back)
    if (!this.spend(`state:${flow.state}`, OIDC_FLOW_TTL_SECONDS))
      return this.failed('state replayed', intent, back)
    if (query.error || !query.code)
      return this.failed('cancelled', intent, back)

    if (intent === 'drive') return this.openDrive(provider, flow, query.code)

    let sub: string
    try {
      const { id_token: idToken } = await this.exchange(
        provider,
        query.code,
        flow.verifier,
      )
      if (typeof idToken !== 'string') throw new Error('no id token')
      ;({ sub } = await this.verifier.verify(idToken, provider, {
        nonce: flow.nonce,
      }))
    } catch (error) {
      return this.failed(
        error instanceof IdTokenError ? error.reason : 'exchange',
        intent,
      )
    }
    const subjectKey = this.subjectKey(provider.id, sub)

    if (intent === 'link') {
      if (!flow.uid) return this.failed('flow', intent)
      return this.link(flow.uid, provider.id, subjectKey)
    }

    const [identity] = await this.db.db
      .update(userIdentitiesTable)
      .set({ lastUsedAt: new Date() })
      .where(
        and(
          eq(userIdentitiesTable.provider, provider.id),
          eq(userIdentitiesTable.subjectKey, subjectKey),
        ),
      )
      .returning({ userId: userIdentitiesTable.userId })
    if (!identity) return { kind: 'unknown' }
    return {
      kind: 'sign_in',
      userId: identity.userId,
      stepToken: this.jwt.sign(
        {
          purpose: 'oidc_step',
          sub: identity.userId,
          provider: provider.id,
          jti: randomUUID(),
        } satisfies StepClaims,
        {
          secret: `${env.JWT_SECRET}:oidc_step`,
          expiresIn: OIDC_STEP_TTL_SECONDS,
        },
      ),
    }
  }

  /**
   * The account signed in at the provider and waiting for its data key, or
   * 401: no step, expired, already used.
   */
  readStep(token: string | undefined): {
    userId: string
    provider: OidcProvider
    jti: string
  } {
    if (token) {
      try {
        const claims = this.jwt.verify<StepClaims>(token, {
          secret: `${env.JWT_SECRET}:oidc_step`,
        })
        if (
          claims.purpose === 'oidc_step' &&
          !this.isSpent(`step:${claims.jti}`)
        )
          return {
            userId: claims.sub,
            provider: claims.provider,
            jti: claims.jti,
          }
      } catch {
        // Falls through to the refusal.
      }
    }
    throw new UnauthorizedException('Sign in again')
  }

  /** A step opens one session only. */
  spendStep(jti: string): void {
    this.spend(`step:${jti}`, OIDC_STEP_TTL_SECONDS)
  }

  /** The admin account signs in on the tailnet, never with an outside account (ADR 0012). */
  async refuseAdmin(userId: string): Promise<void> {
    const [user] = await this.db.db
      .select({ role: usersTable.role })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (user?.role === 'admin')
      throw new ForbiddenException('Not for the admin account')
  }

  /** The email of the account behind a step (the password is checked against it). */
  async emailOf(userId: string): Promise<string> {
    const [user] = await this.db.db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
    if (!user) throw new UnauthorizedException('Sign in again')
    return user.email
  }

  async list(userId: string): Promise<LinkedIdentity[]> {
    const rows = await this.db.db
      .select({
        provider: userIdentitiesTable.provider,
        linkedAt: userIdentitiesTable.createdAt,
        lastUsedAt: userIdentitiesTable.lastUsedAt,
      })
      .from(userIdentitiesTable)
      .where(eq(userIdentitiesTable.userId, userId))
    return rows
  }

  async unlink(userId: string, id: string): Promise<void> {
    const provider = this.provider(id)
    const removed = await this.db.db
      .delete(userIdentitiesTable)
      .where(
        and(
          eq(userIdentitiesTable.userId, userId),
          eq(userIdentitiesTable.provider, provider.id),
        ),
      )
      .returning({ id: userIdentitiesTable.id })
    if (removed.length === 0) throw new NotFoundException()
    this.security?.emit(userId, {
      kind: 'identity_unlinked',
      provider: provider.id,
    })
  }

  private async link(
    userId: string,
    provider: OidcProvider,
    subjectKey: string,
  ): Promise<CallbackOutcome> {
    try {
      await this.db.db
        .insert(userIdentitiesTable)
        .values({ userId, provider, subjectKey })
        // Linked again (another outside account, or the same): the new one wins.
        .onConflictDoUpdate({
          target: [userIdentitiesTable.userId, userIdentitiesTable.provider],
          set: { subjectKey, lastUsedAt: null, createdAt: new Date() },
        })
    } catch (error) {
      if (uniqueViolation(error) !== null) return { kind: 'taken' }
      // The database refuses an admin (ADR 0012) or an unfinished invitation.
      return this.failed('link refused', 'link')
    }
    this.security?.emit(userId, { kind: 'identity_linked', provider })
    return { kind: 'linked' }
  }

  /**
   * Back from Google with Drive's consent (#898): the access token, if it
   * really holds `drive.file`, is kept in memory for the account that
   * started the trip, never stored.
   */
  private async openDrive(
    provider: OidcProviderConfig,
    flow: FlowClaims,
    code: string,
  ): Promise<CallbackOutcome> {
    if (!flow.uid || !flow.back) return this.failed('flow', 'drive', flow.back)
    try {
      const body = await this.exchange(provider, code, flow.verifier)
      const scopes = typeof body.scope === 'string' ? body.scope.split(' ') : []
      if (
        typeof body.access_token !== 'string' ||
        !scopes.includes(DRIVE_FILE_SCOPE)
      )
        return this.failed('drive scope', 'drive', flow.back)
      const seconds =
        typeof body.expires_in === 'number' && body.expires_in > 0
          ? Math.min(body.expires_in, 3600)
          : 3600
      this.driveGrants.put(flow.uid, {
        accessToken: body.access_token,
        expiresAt: new Date(Date.now() + seconds * 1000),
      })
    } catch {
      return this.failed('exchange', 'drive', flow.back)
    }
    return { kind: 'drive', back: flow.back }
  }

  private async exchange(
    provider: OidcProviderConfig,
    code: string,
    verifier: string,
  ): Promise<Record<string, unknown>> {
    const response = await this.fetchFn(provider.tokenEndpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: this.redirectUri(provider.id),
        client_id: provider.clientId,
        client_secret: provider.clientSecret(),
        ...(provider.pkce ? { code_verifier: verifier } : {}),
      }).toString(),
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error('token endpoint')
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null) throw new Error('token body')
    return body as Record<string, unknown>
  }

  /** The provider's id of the person, as the database keeps it. */
  subjectKey(provider: OidcProvider, sub: string): string {
    return createHmac('sha256', `${env.JWT_SECRET}:oidc_subject`)
      .update(`${provider}:${sub}`)
      .digest('hex')
  }

  private readFlow(token: string | undefined): FlowClaims | null {
    if (!token) return null
    try {
      const claims = this.jwt.verify<FlowClaims>(token, {
        secret: `${env.JWT_SECRET}:oidc_flow`,
      })
      return claims.purpose === 'oidc_flow' ? claims : null
    } catch {
      return null
    }
  }

  /** Logs the reason only (never a code, token, `sub` or email). */
  private failed(
    reason: string,
    intent: OidcIntent,
    back?: string,
  ): CallbackOutcome {
    this.logger.warn(`Outside sign-in refused: ${reason}`)
    return { kind: 'failed', intent, ...(back ? { back } : {}) }
  }

  /** True the first time a key is spent, false after. */
  private spend(key: string, ttlSeconds: number): boolean {
    const now = Date.now()
    for (const [old, until] of this.spent)
      if (until <= now) this.spent.delete(old)
    if (this.spent.has(key)) return false
    this.spent.set(key, now + ttlSeconds * 1000)
    return true
  }

  private isSpent(key: string): boolean {
    const until = this.spent.get(key)
    return until !== undefined && until > Date.now()
  }
}
