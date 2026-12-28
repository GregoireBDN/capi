import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { and, eq } from 'drizzle-orm'
import { createHmac, randomUUID } from 'node:crypto'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { DRIVE_FILE_SCOPE, DriveGrants } from './drive-grants'
import {
  type CallbackOutcome,
  challengeOf,
  type FlowClaims,
  OIDC_FLOW_TTL_SECONDS,
  OIDC_STEP_TTL_SECONDS,
  type OidcIntent,
  randomToken,
  sameText,
  type StepClaims,
} from './flow'
import { IdTokenError, IdTokenVerifier } from './id-token'
import type { IdTokenClaims } from './id-token'
import { IdentityLinks } from './identity-links'
import { type OidcProvider, userIdentitiesTable } from './oidc.schema'
import { PhotoOffers } from './photo-offers'
import {
  OIDC_FETCH,
  OIDC_PROVIDERS_CONFIG,
  type OidcFetch,
  type OidcProviderConfig,
  type OidcProvidersConfig,
} from './providers'

const isPhoto = (intent: OidcIntent) =>
  intent === 'photo' || intent === 'app_photo'

/**
 * Sign in with an outside account, OpenID Connect (#896, ADR 0012):
 * authorization code + PKCE (S256) + `state` + `nonce`, server-side, scope
 * `openid` only (`openid profile` for the one trip that offers the
 * provider's picture as the account's photo, #1580). The provider proves who is there, never more: it signs in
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
    @Inject(IdentityLinks) private readonly links: IdentityLinks,
    @Inject(PhotoOffers) private readonly photos: PhotoOffers,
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
    {
      userId,
      back,
      app,
    }: { userId?: string; back?: string; app?: string } = {},
  ): { url: string; flow: string } {
    const provider = this.provider(id)
    const drive = intent === 'drive'
    const claims: FlowClaims = {
      purpose: 'oidc_flow',
      provider: provider.id,
      intent,
      ...(userId ? { uid: userId } : {}),
      ...(back ? { back } : {}),
      ...(app ? { app } : {}),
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
      code_challenge: challengeOf(claims.verifier),
      code_challenge_method: 'S256',
      ...(drive
        ? {
            // Drive (#898): only the files the person picks, asked apart
            // from the sign-in, no refresh token (`online`).
            scope: DRIVE_FILE_SCOPE,
            include_granted_scopes: 'true',
            access_type: 'online',
          }
        : {
            // The picture is asked only by its own trip (#1580).
            scope: isPhoto(intent) ? 'openid profile' : 'openid',
            nonce: claims.nonce,
            // Always the account chooser: a shared computer never signs in silently.
            prompt: 'select_account',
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
  ): Promise<CallbackOutcome> {
    const provider = this.provider(id)
    const flow = this.readFlow(flowCookie)
    if (!flow || flow.provider !== provider.id)
      return this.failed('flow', 'sign_in')
    const intent = flow.intent
    const app = flow.app !== undefined
    const landing = { back: flow.back, app }
    if (!query.state || !sameText(query.state, flow.state))
      return this.failed('state', intent, landing)
    if (!this.spend(`state:${flow.state}`, OIDC_FLOW_TTL_SECONDS))
      return this.failed('state replayed', intent, landing)
    if (query.error || !query.code)
      return this.failed('cancelled', intent, landing)

    if (intent === 'drive') return this.openDrive(provider, flow, query.code)

    let claims: IdTokenClaims
    try {
      const { id_token: idToken } = await this.exchange(
        provider,
        query.code,
        flow.verifier,
      )
      if (typeof idToken !== 'string') throw new Error('no id token')
      claims = await this.verifier.verify(idToken, provider, {
        nonce: flow.nonce,
      })
    } catch (error) {
      return this.failed(
        error instanceof IdTokenError ? error.reason : 'exchange',
        intent,
        landing,
      )
    }
    const subjectKey = this.subjectKey(provider.id, claims.sub)

    if (intent !== 'sign_in')
      return (
        (await this.asked(flow, subjectKey, claims.picture)) ??
        this.failed('flow', intent, landing)
      )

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
    if (!identity) return { kind: 'unknown', app }
    return {
      kind: 'sign_in',
      app,
      userId: identity.userId,
      stepToken: this.stepToken(identity.userId, flow),
    }
  }

  /**
   * Back from a trip that does not sign in: the picture is offered to
   * whoever asked, linked to Google or not (#1580); the rest links (#1520).
   */
  private asked(flow: FlowClaims, subjectKey: string, picture?: string) {
    return isPhoto(flow.intent)
      ? this.photos.afterProvider(flow, picture)
      : this.links.afterProvider(flow, subjectKey)
  }

  /** What the « Ouvrir mes données » step sends back. */
  private stepToken(userId: string, { provider, app }: FlowClaims): string {
    return this.jwt.sign(
      {
        purpose: 'oidc_step',
        sub: userId,
        provider,
        jti: randomUUID(),
        ...(app ? { app } : {}),
      } satisfies StepClaims,
      {
        secret: `${env.JWT_SECRET}:oidc_step`,
        expiresIn: OIDC_STEP_TTL_SECONDS,
      },
    )
  }

  /**
   * The account signed in at the provider and waiting for its data key, or
   * 401: no step, expired, already used, or one of the phone app without the
   * secret it was started with.
   */
  readStep(
    token: string | undefined,
    verifier?: string,
  ): {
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
          claims.app === (verifier ? challengeOf(verifier) : undefined) &&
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

  /** The admin account signs in on the tailnet, never with Google (ADR 0012). */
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
    const landing = { back: flow.back }
    if (!flow.uid || !flow.back) return this.failed('flow', 'drive', landing)
    try {
      const body = await this.exchange(provider, code, flow.verifier)
      const scopes = typeof body.scope === 'string' ? body.scope.split(' ') : []
      if (
        typeof body.access_token !== 'string' ||
        !scopes.includes(DRIVE_FILE_SCOPE)
      )
        return this.failed('drive scope', 'drive', landing)
      const seconds =
        typeof body.expires_in === 'number' && body.expires_in > 0
          ? Math.min(body.expires_in, 3600)
          : 3600
      this.driveGrants.put(flow.uid, {
        accessToken: body.access_token,
        expiresAt: new Date(Date.now() + seconds * 1000),
      })
    } catch {
      return this.failed('exchange', 'drive', landing)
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
        client_secret: provider.clientSecret,
        code_verifier: verifier,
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
    landing: { back?: string; app?: boolean } = {},
  ): CallbackOutcome {
    this.logger.warn(`Outside sign-in refused: ${reason}`)
    return { kind: 'failed', intent, ...landing }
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
