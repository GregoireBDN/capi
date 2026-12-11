import { createPrivateKey, sign, type KeyObject } from 'node:crypto'
import type { OidcProvider } from './oidc.schema'

/**
 * One OpenID Connect provider (#896, #897): where to send the browser, where
 * to trade the code, the keys that sign its ID tokens and the issuers they
 * may name. A new provider is one more entry here; nothing else changes.
 */
export interface OidcProviderConfig {
  id: OidcProvider
  clientId: string
  /** The client secret, asked at each trade (Apple's is a short signed JWT). */
  clientSecret: (now?: number) => string
  authorizationEndpoint: string
  tokenEndpoint: string
  jwksUri: string
  issuers: readonly string[]
  /** `openid`, or empty for Apple (no scope: Capi asks no name, no email). */
  scope: string
  /** PKCE S256 (Apple's REST API documents none: `state` + `nonce` + secret). */
  pkce: boolean
  /** More of the provider's sign-in page (the account chooser, Apple's mode). */
  authorizationParams: Readonly<Record<string, string>>
}

/** Injection token: the providers turned on, by id (none when unset). */
export const OIDC_PROVIDERS_CONFIG = Symbol('OIDC_PROVIDERS_CONFIG')
export type OidcProvidersConfig = Partial<
  Record<OidcProvider, OidcProviderConfig>
>

/** Injection token: the `fetch` the provider calls go through (specs swap it). */
export const OIDC_FETCH = Symbol('OIDC_FETCH')
export type OidcFetch = typeof fetch

/** Google's endpoints (its discovery document, kept here: no call to find them). */
export function googleProvider(
  clientId: string,
  clientSecret: string,
): OidcProviderConfig {
  return {
    id: 'google',
    clientId,
    clientSecret: () => clientSecret,
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    jwksUri: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
    scope: 'openid',
    pkce: true,
    // Always the account chooser: a shared computer never signs in silently.
    authorizationParams: { prompt: 'select_account' },
  }
}

/** Apple's issuer, and the audience of the client secret it reads. */
export const APPLE_ISSUER = 'https://appleid.apple.com'
/** How long one Apple client secret lives (Apple allows 6 months at most). */
const APPLE_SECRET_TTL_SECONDS = 24 * 60 * 60
/** A new one is signed this long before the old one expires. */
const APPLE_SECRET_RENEW_SECONDS = 60 * 60

/** The `.p8` key as Node reads it: PEM (`\n` allowed) or the file in base64. */
export function applePrivateKey(value: string): KeyObject {
  const pem = value.includes('BEGIN')
    ? value.replace(/\\n/g, '\n')
    : Buffer.from(value, 'base64').toString('utf8')
  const key = createPrivateKey(pem)
  if (key.asymmetricKeyType !== 'ec')
    throw new Error('APPLE_PRIVATE_KEY is not an EC (P-256) key')
  return key
}

/**
 * Apple's client secret (#897): a JWT signed ES256 with the « Sign in with
 * Apple » key, issued by the team, about the Services ID, for Apple. Capi
 * signs one for a day and a new one an hour before that ends, far inside
 * Apple's 6-month limit; it lives in memory only and is never logged.
 */
export class AppleClientSecret {
  private current: { token: string; expiresAt: number } | null = null

  constructor(
    private readonly options: {
      clientId: string
      teamId: string
      keyId: string
      key: KeyObject
    },
  ) {}

  get(now = Date.now()): string {
    const seconds = Math.floor(now / 1000)
    if (
      this.current &&
      this.current.expiresAt - APPLE_SECRET_RENEW_SECONDS > seconds
    )
      return this.current.token
    const expiresAt = seconds + APPLE_SECRET_TTL_SECONDS
    const encode = (part: object) =>
      Buffer.from(JSON.stringify(part)).toString('base64url')
    const signingInput = `${encode({ alg: 'ES256', kid: this.options.keyId })}.${encode(
      {
        iss: this.options.teamId,
        iat: seconds,
        exp: expiresAt,
        aud: APPLE_ISSUER,
        sub: this.options.clientId,
      },
    )}`
    const signature = sign('sha256', Buffer.from(signingInput), {
      key: this.options.key,
      dsaEncoding: 'ieee-p1363',
    }).toString('base64url')
    this.current = { token: `${signingInput}.${signature}`, expiresAt }
    return this.current.token
  }
}

/** Sign in with Apple's endpoints (its REST API, #897). */
export function appleProvider(secret: AppleClientSecret, clientId: string) {
  return {
    id: 'apple',
    clientId,
    clientSecret: (now?: number) => secret.get(now),
    authorizationEndpoint: `${APPLE_ISSUER}/auth/authorize`,
    tokenEndpoint: `${APPLE_ISSUER}/auth/token`,
    jwksUri: `${APPLE_ISSUER}/auth/keys`,
    issuers: [APPLE_ISSUER],
    // No scope: Apple then answers by a plain redirect (`query`), so the
    // flow cookie (SameSite=Lax) comes back; `form_post` is a cross-site
    // POST that would lose it, and Capi needs no name or email.
    scope: '',
    pkce: false,
    authorizationParams: { response_mode: 'query' },
  } satisfies OidcProviderConfig
}

/** Microsoft's « consumers » tenant (personal accounts) has this fixed id. */
const MICROSOFT_CONSUMERS = '9188040d-6c67-4c5b-b112-36a304b66dad'

/** Microsoft identity platform v2 (#897), off unless its env is set. */
export function microsoftProvider(
  clientId: string,
  clientSecret: string,
  tenant = 'consumers',
): OidcProviderConfig {
  const tenantId = tenant === 'consumers' ? MICROSOFT_CONSUMERS : tenant
  const base = `https://login.microsoftonline.com/${tenant}`
  return {
    id: 'microsoft',
    clientId,
    clientSecret: () => clientSecret,
    authorizationEndpoint: `${base}/oauth2/v2.0/authorize`,
    tokenEndpoint: `${base}/oauth2/v2.0/token`,
    jwksUri: `${base}/discovery/v2.0/keys`,
    issuers: [`https://login.microsoftonline.com/${tenantId}/v2.0`],
    scope: 'openid',
    pkce: true,
    authorizationParams: { prompt: 'select_account' },
  }
}

export function oidcProvidersFromEnv(values: {
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  APPLE_CLIENT_ID?: string
  APPLE_TEAM_ID?: string
  APPLE_KEY_ID?: string
  APPLE_PRIVATE_KEY?: string
  MICROSOFT_CLIENT_ID?: string
  MICROSOFT_CLIENT_SECRET?: string
  MICROSOFT_TENANT?: string
}): OidcProvidersConfig {
  const config: OidcProvidersConfig = {}
  if (values.GOOGLE_CLIENT_ID && values.GOOGLE_CLIENT_SECRET)
    config.google = googleProvider(
      values.GOOGLE_CLIENT_ID,
      values.GOOGLE_CLIENT_SECRET,
    )
  if (
    values.APPLE_CLIENT_ID &&
    values.APPLE_TEAM_ID &&
    values.APPLE_KEY_ID &&
    values.APPLE_PRIVATE_KEY
  )
    config.apple = appleProvider(
      new AppleClientSecret({
        clientId: values.APPLE_CLIENT_ID,
        teamId: values.APPLE_TEAM_ID,
        keyId: values.APPLE_KEY_ID,
        key: applePrivateKey(values.APPLE_PRIVATE_KEY),
      }),
      values.APPLE_CLIENT_ID,
    )
  if (values.MICROSOFT_CLIENT_ID && values.MICROSOFT_CLIENT_SECRET)
    config.microsoft = microsoftProvider(
      values.MICROSOFT_CLIENT_ID,
      values.MICROSOFT_CLIENT_SECRET,
      values.MICROSOFT_TENANT,
    )
  return config
}

/** Google Picker's settings (#898): set only with the Google client. */
export interface DrivePickerConfig {
  apiKey: string
  /** The Cloud project's number: the Picker's app id. */
  appId: string
}

/** Injection token: Drive's Picker settings, or null when Drive is off. */
export const DRIVE_PICKER_CONFIG = Symbol('DRIVE_PICKER_CONFIG')

export function drivePickerFromEnv(values: {
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  GOOGLE_PICKER_API_KEY?: string
  GOOGLE_PROJECT_NUMBER?: string
}): DrivePickerConfig | null {
  if (!oidcProvidersFromEnv(values).google) return null
  if (!values.GOOGLE_PICKER_API_KEY || !values.GOOGLE_PROJECT_NUMBER)
    return null
  return {
    apiKey: values.GOOGLE_PICKER_API_KEY,
    appId: values.GOOGLE_PROJECT_NUMBER,
  }
}
