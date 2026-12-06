/** Runtime configuration, read from the environment the MCP client starts us with. */
export interface Config {
  /** Origin of the app (web or API), without a trailing slash or `/api`. */
  apiUrl: string
  /** Personal access token (`fin_pat_…`): `read`, or `write` for the write tools. */
  token: string
}

import { readEnv } from './env.js'

export class ConfigError extends Error {}

const TOKEN_PATTERN = /^fin_pat_[A-Za-z0-9_-]{43}$/

/**
 * Whether a plain-`http` URL may carry the token (#837): only to this machine, a
 * name with no dot (a Docker service or a tailnet MagicDNS short name, never
 * resolved on the public internet) or the tailnet, which WireGuard encrypts.
 */
export function isPrivateHttpHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (host.startsWith('[')) {
    const ip = host.slice(1, -1)
    // ::1, and Tailscale's IPv6 range fd7a:115c:a1e0::/48.
    return ip === '::1' || /^fd7a:115c:a1e0:/.test(ip)
  }
  const ipv4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host)
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])]
    // 127.0.0.0/8, and the tailnet's 100.64.0.0/10.
    return a === 127 || (a === 100 && b >= 64 && b <= 127)
  }
  return (
    !host.includes('.') ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.ts.net')
  )
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const rawUrl = readEnv(env, 'CAPI_API_URL')
  const token = readEnv(env, 'CAPI_API_TOKEN')
  if (!rawUrl) {
    throw new ConfigError(
      'CAPI_API_URL is not set (e.g. http://localhost:4000 or the app URL on the tailnet).',
    )
  }
  if (!token) {
    throw new ConfigError(
      'CAPI_API_TOKEN is not set: create a token on the profile page of the app (read scope, or write for the write tools).',
    )
  }
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    throw new ConfigError('CAPI_API_URL is not a valid URL.')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ConfigError('CAPI_API_URL must be an http(s) URL.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new ConfigError(
      'CAPI_API_URL must be a plain origin (no credentials, query or hash).',
    )
  }
  if (url.protocol === 'http:' && !isPrivateHttpHost(url.hostname)) {
    throw new ConfigError(
      `CAPI_API_URL must use https (e.g. https://${url.host}): plain http is accepted only for localhost or the tailnet, so the token never travels in clear.`,
    )
  }
  if (!TOKEN_PATTERN.test(token)) {
    throw new ConfigError(
      'CAPI_API_TOKEN is not a personal access token (expected fin_pat_ followed by 43 characters).',
    )
  }
  const path = url.pathname.replace(/\/+$/, '').replace(/\/api$/, '')
  return { apiUrl: `${url.origin}${path}`, token }
}
