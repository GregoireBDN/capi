import { createPublicKey, timingSafeEqual, verify } from 'node:crypto'
import type { JsonWebKey } from 'node:crypto'
import type { OidcFetch, OidcProviderConfig } from './providers'
import { OIDC_FETCH_TIMEOUT_MS } from './providers'
import { SECOND_MS } from '#/common/durations'

/** What Capi keeps of a checked ID token: the provider's id of the person. */
export interface IdTokenClaims {
  sub: string
  /** The address of the person's picture, when the scope asked for it. */
  picture?: string
}

/** Any reason an ID token is refused; the message is fixed, never the token. */
export class IdTokenError extends Error {
  constructor(readonly reason: string) {
    super(`ID token refused: ${reason}`)
  }
}

interface Jwk extends JsonWebKey {
  kid?: string
  alg?: string
  use?: string
}

/** Clock skew allowed on `exp` / `iat`, in seconds. */
const LEEWAY_SECONDS = 60
/** How long a provider's keys are kept before they are asked again. */
const JWKS_TTL_MS = 60 * 60 * 1000

function decodeJson(part: string): Record<string, unknown> {
  const value: unknown = JSON.parse(Buffer.from(part, 'base64url').toString())
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new IdTokenError('malformed')
  return value as Record<string, unknown>
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * Checks an ID token the way OpenID Connect Core § 3.1.3.7 says: RS256
 * signed by one of the provider's keys, issued by it, for this client, not
 * expired, carrying the `nonce` of this sign-in (and, if it names an email,
 * a verified one). The
 * keys come from the provider's JWKS, kept an hour and asked again when an
 * unknown `kid` shows up (a key rotation).
 */
export class IdTokenVerifier {
  private readonly keys = new Map<string, { at: number; keys: Jwk[] }>()

  constructor(private readonly fetchFn: OidcFetch) {}

  async verify(
    token: string,
    provider: OidcProviderConfig,
    expected: { nonce: string },
    now = Date.now(),
  ): Promise<IdTokenClaims> {
    const parts = token.split('.')
    if (parts.length !== 3) throw new IdTokenError('malformed')
    const [headerPart, payloadPart, signaturePart] = parts as [
      string,
      string,
      string,
    ]
    let header: Record<string, unknown>
    let payload: Record<string, unknown>
    try {
      header = decodeJson(headerPart)
      payload = decodeJson(payloadPart)
    } catch {
      throw new IdTokenError('malformed')
    }
    if (header['alg'] !== 'RS256') throw new IdTokenError('algorithm')
    const kid = typeof header['kid'] === 'string' ? header['kid'] : undefined
    const jwk = await this.keyFor(provider, kid, now)
    const signed = verify(
      'RSA-SHA256',
      Buffer.from(`${headerPart}.${payloadPart}`),
      createPublicKey({ key: jwk, format: 'jwk' }),
      Buffer.from(signaturePart, 'base64url'),
    )
    if (!signed) throw new IdTokenError('signature')

    if (
      typeof payload['iss'] !== 'string' ||
      !provider.issuers.includes(payload['iss'])
    )
      throw new IdTokenError('issuer')
    const aud = payload['aud']
    const audiences = Array.isArray(aud) ? aud : [aud]
    if (!audiences.includes(provider.clientId))
      throw new IdTokenError('audience')
    if (audiences.length > 1 && payload['azp'] !== provider.clientId)
      throw new IdTokenError('audience')
    const seconds = now / SECOND_MS
    if (
      typeof payload['exp'] !== 'number' ||
      payload['exp'] + LEEWAY_SECONDS < seconds
    )
      throw new IdTokenError('expired')
    if (
      typeof payload['iat'] === 'number' &&
      payload['iat'] - LEEWAY_SECONDS > seconds
    )
      throw new IdTokenError('issued in the future')
    if (
      typeof payload['nonce'] !== 'string' ||
      !sameText(payload['nonce'], expected.nonce)
    )
      throw new IdTokenError('nonce')
    // Capi asks no email (scope `openid`): a token that says
    // anyway must say verified (a boolean, or older tokens'
    // string); one that says nothing is matched by `sub` alone, never by email.
    const verified = payload['email_verified']
    if (verified !== undefined && verified !== true && verified !== 'true')
      throw new IdTokenError('email not verified')
    if (typeof payload['sub'] !== 'string' || payload['sub'].length === 0)
      throw new IdTokenError('subject')
    return { sub: payload['sub'], ...pictureOf(payload) }
  }

  private async keyFor(
    provider: OidcProviderConfig,
    kid: string | undefined,
    now: number,
  ): Promise<Jwk> {
    const cached = this.keys.get(provider.jwksUri)
    const fresh = cached && now - cached.at < JWKS_TTL_MS
    let keys = fresh ? cached.keys : await this.fetchKeys(provider, now)
    let jwk = pick(keys, kid)
    if (!jwk && fresh) {
      keys = await this.fetchKeys(provider, now)
      jwk = pick(keys, kid)
    }
    if (!jwk) throw new IdTokenError('unknown key')
    return jwk
  }

  private async fetchKeys(
    provider: OidcProviderConfig,
    now: number,
  ): Promise<Jwk[]> {
    let body: unknown
    try {
      const response = await this.fetchFn(provider.jwksUri, {
        signal: AbortSignal.timeout(OIDC_FETCH_TIMEOUT_MS),
      })
      if (!response.ok) throw new IdTokenError('keys unavailable')
      body = await response.json()
    } catch (error) {
      if (error instanceof IdTokenError) throw error
      throw new IdTokenError('keys unavailable')
    }
    const list = (body as { keys?: unknown })?.keys
    const keys = Array.isArray(list)
      ? (list as Jwk[]).filter(
          (key) => key?.kty === 'RSA' && (key.use ?? 'sig') === 'sig',
        )
      : []
    this.keys.set(provider.jwksUri, { at: now, keys })
    return keys
  }
}

function pick(keys: Jwk[], kid: string | undefined): Jwk | undefined {
  if (kid) return keys.find((key) => key.kid === kid)
  return keys.length === 1 ? keys[0] : undefined
}

/** Only there when the trip asked for the profile (#1580). */
function pictureOf(payload: Record<string, unknown>): { picture?: string } {
  const picture = payload['picture']
  return typeof picture === 'string' ? { picture } : {}
}
