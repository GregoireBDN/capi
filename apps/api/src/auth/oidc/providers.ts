import type { OidcProvider } from './oidc.schema'

/**
 * One OpenID Connect provider (#896): where to send the browser, where to
 * trade the code, the keys that sign its ID tokens and the issuers they
 * may name. Apple and others add an entry (#897); nothing else changes.
 */
export interface OidcProviderConfig {
  id: OidcProvider
  clientId: string
  clientSecret: string
  authorizationEndpoint: string
  tokenEndpoint: string
  jwksUri: string
  issuers: readonly string[]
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
    clientSecret,
    authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenEndpoint: 'https://oauth2.googleapis.com/token',
    jwksUri: 'https://www.googleapis.com/oauth2/v3/certs',
    issuers: ['https://accounts.google.com', 'accounts.google.com'],
  }
}

export function oidcProvidersFromEnv(values: {
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
}): OidcProvidersConfig {
  const config: OidcProvidersConfig = {}
  if (values.GOOGLE_CLIENT_ID && values.GOOGLE_CLIENT_SECRET)
    config.google = googleProvider(
      values.GOOGLE_CLIENT_ID,
      values.GOOGLE_CLIENT_SECRET,
    )
  return config
}
