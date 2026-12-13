import * as crypto from 'node:crypto'
import { z } from 'zod'
import type { AccessTokenScope } from '#/auth/access-tokens/access-tokens.schema'
import type { DatabaseService } from '#/database/database.service'
import {
  OAUTH_CLIENT_NAME_MAX_LENGTH,
  OAUTH_DEFAULT_CLIENT_NAME,
  OAUTH_RANDOM_BYTES,
} from './oauth.constants'
import type { OAuthClient } from './oauth.schema'

/**
 * The OAuth server's errors, shapes and small helpers (#973: split out of
 * `oauth.service.ts`).
 */

export type Db = DatabaseService['db']
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/** An RFC 6749 §5.2 / RFC 7591 §3.2.2 error, rendered as `{ error, error_description }`. */
export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400,
    /** Sent as `Retry-After` (a 429). */
    readonly retryAfterSeconds?: number,
  ) {
    super(description)
    this.name = 'OAuthError'
  }
}

export interface OAuthTokenResponse {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  refresh_token: string
  scope: string
}

export interface AuthenticatedOAuthToken {
  grantId: string
  userId: string
  scope: AccessTokenScope
  expiresAt: Date
  /** The user's data key wrapped by this access token (#748), or null. */
  dataKey: string | null
}

export interface OAuthUse {
  grantId: string
  method: string
  route: string
  statusCode: number
}

/**
 * Scopes a client may ask: `read`, `write`, and `offline_access`, which
 * ChatGPT may add (#1055) and which changes nothing since every grant
 * already gets a refresh token.
 */
const ASKABLE_SCOPES: readonly string[] = ['read', 'write', 'offline_access']

/** The scopes a space-separated `scope` asks, or `null` when one is unknown. */
export function askedScopes(raw: string | undefined): string[] | null {
  const scopes = (raw ?? '').split(' ').filter(Boolean)
  return scopes.every((scope) => ASKABLE_SCOPES.includes(scope)) ? scopes : null
}

/** Space-separated OAuth scope string of a grant scope (`write` includes `read`). */
export const scopeString = (scope: AccessTokenScope) =>
  scope === 'write' ? 'read write' : 'read'

export const secret = (prefix: string) =>
  prefix + crypto.randomBytes(OAUTH_RANDOM_BYTES).toString('base64url')

export const s256 = (verifier: string) =>
  crypto.createHash('sha256').update(verifier).digest('base64url')

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

/**
 * Characters a consent screen must never show (#835): control and format
 * characters (`\p{Cc}`, `\p{Cf}`: bidirectional overrides and isolates,
 * zero-width spaces and joiners, soft hyphen, BOM, tags), line and paragraph
 * separators, lone surrogates, and the fillers that draw nothing (combining
 * grapheme joiner, Hangul fillers, braille blank, Mongolian vowel separator).
 */
const INVISIBLE_CHARACTERS =
  /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}\u034f\u115f\u1160\u180e\u2800\u3164\uffa0]/gu

/**
 * The client name the owner reads on the consent page: whitespace (tabs and
 * line breaks included) becomes one space, invisible characters are removed,
 * so the name shown is the name stored, then it is cut to its maximum length
 * without splitting a character.
 */
export function cleanClientName(name: unknown): string {
  if (typeof name !== 'string') return OAUTH_DEFAULT_CLIENT_NAME
  const cleaned = name
    .replace(/[\t\n\v\f\r\u0085\u2028\u2029]/g, ' ')
    .replace(INVISIBLE_CHARACTERS, '')
    .replace(/\s+/gu, ' ')
    .trim()
  const cut = Array.from(cleaned)
    .slice(0, OAUTH_CLIENT_NAME_MAX_LENGTH)
    .join('')
    .trim()
  return cut || OAUTH_DEFAULT_CLIENT_NAME
}

export const registrationSchema = z.looseObject({
  redirect_uris: z.array(z.string().max(2048)).min(1).max(10),
  client_name: z.unknown().optional(),
  token_endpoint_auth_method: z.string().optional(),
  grant_types: z.array(z.string()).optional(),
  response_types: z.array(z.string()).optional(),
})

const field = z.string().max(4096)
export const tokenRequestSchema = z.discriminatedUnion('grant_type', [
  z.looseObject({
    grant_type: z.literal('authorization_code'),
    code: field,
    redirect_uri: field,
    client_id: field,
    code_verifier: field,
    resource: field.optional(),
  }),
  z.looseObject({
    grant_type: z.literal('refresh_token'),
    refresh_token: field,
    client_id: field,
    scope: field.optional(),
    resource: field.optional(),
  }),
])

export interface ValidatedAuthorization {
  client: OAuthClient
  redirectUri: string
  requestedScope: AccessTokenScope
  state: string | undefined
  resource: string
}
