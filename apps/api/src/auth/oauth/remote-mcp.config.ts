/**
 * Remote MCP access (#78, ADR 0003): where the OAuth authorization server and
 * the MCP resource live. Pure (no `env` import) so specs build their own.
 */

/**
 * The assistants' connector callbacks and the name the owner reads for each
 * (#1055): Claude's (claude.ai today, claude.com announced), ChatGPT's
 * stable one, which it uses because the authorization responses carry `iss`
 * (RFC 9207, `authorization_response_iss_parameter_supported`), and the
 * Gemini app's (#1056): Google's connected apps return to
 * `oauth-redirect.googleusercontent.com/r/…` or `/a/…`, the rest of the
 * path chosen by Google, so those two end with `/*` (production host only,
 * never Google's sandbox or test hosts).
 */
export const ASSISTANT_CALLBACKS: Readonly<Record<string, string>> = {
  'https://claude.ai/api/mcp/auth_callback': 'Claude',
  'https://claude.com/api/mcp/auth_callback': 'Claude',
  'https://chatgpt.com/connector_platform_oauth_redirect': 'ChatGPT',
  'https://oauth-redirect.googleusercontent.com/r/*': 'Gemini',
  'https://oauth-redirect.googleusercontent.com/a/*': 'Gemini',
}

/**
 * What a `/*` entry accepts after its prefix: path segments of unreserved
 * characters, never `.` or `..` alone, no query, no fragment, no escape.
 */
const WILDCARD_REST = /^[\w~-][\w.~-]*(?:\/[\w~-][\w.~-]*)*$/

/** Whether `uri` is the allow-list entry `entry` (exact, or under its `/*`). */
function matchesEntry(entry: string, uri: string): boolean {
  if (!entry.endsWith('/*')) return entry === uri
  const prefix = entry.slice(0, -1)
  return uri.startsWith(prefix) && WILDCARD_REST.test(uri.slice(prefix.length))
}

/** Whether a redirect URI is allowed by `allowed` (the server's allow-list). */
export function redirectUriAllowed(
  uri: string,
  allowed: readonly string[],
): boolean {
  return allowed.some((entry) => matchesEntry(entry, uri))
}

/**
 * Whether an authorization may return to `uri`: one the client registered,
 * exactly, and still in the server's allow-list.
 */
export function mayRedirectTo(
  client: { redirectUris: readonly string[] },
  uri: string,
  config: { redirectUris: readonly string[] },
): boolean {
  return (
    client.redirectUris.includes(uri) &&
    redirectUriAllowed(uri, config.redirectUris)
  )
}

function assistantOfCallback(uri: string): string | undefined {
  const entry = Object.keys(ASSISTANT_CALLBACKS).find((known) =>
    matchesEntry(known, uri),
  )
  return entry === undefined ? undefined : ASSISTANT_CALLBACKS[entry]
}

/** Callbacks a client may register when `REMOTE_MCP_REDIRECT_URIS` is empty. */
export const DEFAULT_REMOTE_MCP_REDIRECT_URIS = Object.keys(ASSISTANT_CALLBACKS)

/**
 * The assistant all these callbacks belong to, if one: its name replaces
 * whatever `client_name` the registration asked, since the code can only
 * reach that assistant.
 */
export function assistantOfCallbacks(
  redirectUris: readonly string[],
): string | undefined {
  const names = new Set(redirectUris.map(assistantOfCallback))
  const [name] = names
  return names.size === 1 ? name : undefined
}

/** Dev default: the MCP adapter (`apps/mcp --http`) on its default port. */
export const DEV_REMOTE_MCP_PUBLIC_URL = 'http://localhost:4100'

/** Path of the MCP endpoint on the adapter's public origin. */
export const MCP_ENDPOINT_PATH = '/mcp'

export interface RemoteMcpConfig {
  /** `REMOTE_MCP_ENABLED=true`. Off: no OAuth route is mounted and OAuth tokens are refused. */
  enabled: boolean
  /** OAuth issuer: the adapter's public origin (`https://capi-mcp.example.com`). */
  issuer: string
  /** The MCP endpoint, the only audience OAuth tokens are issued for (RFC 8707). */
  resource: string
  /** The consent page of the web app (on the tailnet). */
  authorizationEndpoint: string
  /** Redirect URIs a client may register: exact, or a prefix ending with `/*`. */
  redirectUris: string[]
}

/** Injection token of the {@link RemoteMcpConfig} (`env.remoteMcp` in the app). */
export const REMOTE_MCP_CONFIG = Symbol('REMOTE_MCP_CONFIG')

const isLoopback = (url: URL) =>
  ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)

function parseRedirectUris(raw: string | undefined): string[] {
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
  if (entries.length === 0) return [...DEFAULT_REMOTE_MCP_REDIRECT_URIS]
  return entries.map((entry) => {
    let url: URL
    try {
      url = new URL(entry)
    } catch {
      throw new Error(`REMOTE_MCP_REDIRECT_URIS: "${entry}" is not a URL`)
    }
    const wildcard = entry.indexOf('*')
    if (
      (wildcard !== -1 &&
        (wildcard !== entry.length - 1 ||
          !entry.endsWith('/*') ||
          url.protocol !== 'https:')) ||
      url.search ||
      url.hash ||
      url.username ||
      url.password ||
      !(
        url.protocol === 'https:' ||
        (url.protocol === 'http:' && isLoopback(url))
      )
    ) {
      throw new Error(
        `REMOTE_MCP_REDIRECT_URIS: "${entry}" must be an https URL (or http on localhost) without credentials, query or fragment, a "*" only as a final "/*" of an https URL`,
      )
    }
    return entry
  })
}

/** Canonical form of a resource URI: lowercase scheme and host, no trailing slash. */
export function canonicalResource(value: string): string | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.hash || url.search || url.username || url.password) return null
  // `URL` already lowercases the scheme and the host.
  return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`
}

export function resolveRemoteMcp(values: {
  APP_URL: string
  REMOTE_MCP_ENABLED: boolean
  REMOTE_MCP_PUBLIC_URL?: string
  REMOTE_MCP_REDIRECT_URIS?: string
  isProduction: boolean
}): RemoteMcpConfig {
  const enabled = values.REMOTE_MCP_ENABLED
  if (enabled && values.isProduction && !values.REMOTE_MCP_PUBLIC_URL) {
    throw new Error(
      'REMOTE_MCP_PUBLIC_URL: required when REMOTE_MCP_ENABLED=true in production',
    )
  }
  const publicUrl = new URL(
    values.REMOTE_MCP_PUBLIC_URL ?? DEV_REMOTE_MCP_PUBLIC_URL,
  )
  if (
    publicUrl.pathname !== '/' ||
    publicUrl.search ||
    publicUrl.hash ||
    publicUrl.username ||
    publicUrl.password
  ) {
    throw new Error(
      'REMOTE_MCP_PUBLIC_URL: must be a plain origin (scheme, host and port only)',
    )
  }
  if (enabled && values.isProduction && publicUrl.protocol !== 'https:') {
    throw new Error('REMOTE_MCP_PUBLIC_URL: must use https in production')
  }
  const issuer = publicUrl.origin
  return {
    enabled,
    issuer,
    resource: `${issuer}${MCP_ENDPOINT_PATH}`,
    authorizationEndpoint: new URL('/oauth/authorize', values.APP_URL).href,
    redirectUris: parseRedirectUris(values.REMOTE_MCP_REDIRECT_URIS),
  }
}
