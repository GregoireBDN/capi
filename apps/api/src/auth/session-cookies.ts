import type { FastifyReply, FastifyRequest } from 'fastify'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  EXAMPLE_PASS_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  SESSION_MAX_LIFETIME_MS,
} from '#/auth/auth.constants'
import type { SessionTokens } from '#/auth/refresh-tokens'
import { env } from '#/config/env'
import { SECOND_MS } from '#/common/durations'

/** Unprefixed names: every cookie before #217, and the names outside production. */
const UNPREFIXED_ACCESS_COOKIE = 'token'
const UNPREFIXED_REFRESH_COOKIE = 'refresh_token'
/** The secret that opens the session's copy of the data key (#745). */
const UNPREFIXED_KEY_COOKIE = 'data_key'
/**
 * The example pass (#1538, `auth/example-pass.ts`): while the browser holds
 * it, `JwtGuard` answers reads from the example account.
 */
const UNPREFIXED_EXAMPLE_COOKIE = 'example'
/**
 * `__Host-` (ASVS 3.4.4, #217): the browser only accepts such a cookie with
 * `Secure`, `Path=/` and no `Domain`, so a sibling subdomain can't set one for
 * the app (cookie tossing) the way it can set a plain `token` on the parent
 * domain.
 */
const HOST_COOKIE_PREFIX = '__Host-'

/**
 * Path the refresh cookie used before it moved to `/`. A leftover cookie there
 * would shadow the current one on `/api/auth/*` requests (the most specific
 * path is sent first) and present a revoked token, so it is cleared whenever
 * the session cookies are set or cleared.
 */
const LEGACY_REFRESH_COOKIE_PATH = '/api/auth'

/** Names and attributes of the session cookies, for one deployment. */
export interface SessionCookieConfig {
  /** `Secure` cookies, `__Host-` names (production). */
  secure: boolean
  /** Access token cookie, read by `JwtGuard`. */
  access: string
  /**
   * Refresh token cookie (httpOnly, first-party: the browser reaches the API
   * through the web origin's `/api` proxy). Scoped to `/` rather than
   * `/api/auth` because the web app's SSR guard must see it on page requests
   * (`/dashboard`, ...) to renew an expired access token before deciding to
   * redirect to the login page.
   */
  refresh: string
  /**
   * Data key cookie (ADR 0011 B1, #745): the secret that opens the copy of
   * the user's data key kept on the session's refresh token row. Only the
   * browser holds it; it lives as long as the session can.
   */
  key: string
  /** The example pass (#1538): signed, two hours, gives reads only. */
  example: string
}

/**
 * `__Host-` needs `Secure`, which browsers refuse over plain HTTP outside
 * `localhost` (the phone reaching `vite dev --host` on the LAN, Safari on
 * `localhost`): outside production the cookies keep their plain names.
 */
export function sessionCookieConfig(secure: boolean): SessionCookieConfig {
  if (!secure) {
    return {
      secure,
      access: UNPREFIXED_ACCESS_COOKIE,
      refresh: UNPREFIXED_REFRESH_COOKIE,
      key: UNPREFIXED_KEY_COOKIE,
      example: UNPREFIXED_EXAMPLE_COOKIE,
    }
  }
  return {
    secure,
    access: `${HOST_COOKIE_PREFIX}${UNPREFIXED_ACCESS_COOKIE}`,
    refresh: `${HOST_COOKIE_PREFIX}${UNPREFIXED_REFRESH_COOKIE}`,
    key: `${HOST_COOKIE_PREFIX}${UNPREFIXED_KEY_COOKIE}`,
    example: `${HOST_COOKIE_PREFIX}${UNPREFIXED_EXAMPLE_COOKIE}`,
  }
}

export const SESSION_COOKIES = sessionCookieConfig(env.isProduction)

function cookieOptions(config: SessionCookieConfig) {
  return {
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secure: config.secure,
  } as const
}

/** The access token presented by the browser (current name only). */
export function readAccessCookie(
  req: FastifyRequest,
  config: SessionCookieConfig = SESSION_COOKIES,
): string | undefined {
  return req.cookies?.[config.access] || undefined
}

/**
 * The refresh token presented by the browser (current name only: the plain
 * `refresh_token` fallback of the #217 migration is gone since #226).
 */
export function readRefreshCookie(
  req: FastifyRequest,
  config: SessionCookieConfig = SESSION_COOKIES,
): string | undefined {
  return req.cookies?.[config.refresh] || undefined
}

/** The data key cookie's secret (#745), if the browser holds one. */
export function readKeyCookie(
  req: FastifyRequest,
  config: SessionCookieConfig = SESSION_COOKIES,
): string | undefined {
  return req.cookies?.[config.key] || undefined
}

/** The example pass presented by the browser (#1538), if any. */
export function readExampleCookie(
  req: FastifyRequest,
  config: SessionCookieConfig = SESSION_COOKIES,
): string | undefined {
  return req.cookies?.[config.example] || undefined
}

/** Sets (a pass) or clears (null) the example cookie (#1538). */
export function setExampleCookie(
  reply: FastifyReply,
  pass: string | null,
  config: SessionCookieConfig = SESSION_COOKIES,
): FastifyReply {
  const options = cookieOptions(config)
  return pass === null
    ? reply.clearCookie(config.example, options)
    : reply.cookie(config.example, pass, {
        ...options,
        maxAge: EXAMPLE_PASS_TTL_SECONDS,
      })
}

/** Sets (a string) or clears (null) the data key cookie (#745). */
export function setKeyCookie(
  reply: FastifyReply,
  secret: string | null,
  config: SessionCookieConfig = SESSION_COOKIES,
): FastifyReply {
  const options = cookieOptions(config)
  return secret === null
    ? reply.clearCookie(config.key, options)
    : reply.cookie(config.key, secret, {
        ...options,
        maxAge: SESSION_MAX_LIFETIME_MS / SECOND_MS,
      })
}

/**
 * Clears the cookies of older releases: the refresh cookie at its old path
 * and, in production, the plain pair from before `__Host-` (never read any
 * more, cleared so stragglers don't linger).
 */
function clearLegacyCookies(
  reply: FastifyReply,
  config: SessionCookieConfig,
): FastifyReply {
  const options = cookieOptions(config)
  reply.clearCookie(UNPREFIXED_REFRESH_COOKIE, {
    ...options,
    path: LEGACY_REFRESH_COOKIE_PATH,
  })
  if (config.access !== UNPREFIXED_ACCESS_COOKIE) {
    reply
      .clearCookie(UNPREFIXED_ACCESS_COOKIE, options)
      .clearCookie(UNPREFIXED_REFRESH_COOKIE, options)
  }
  return reply
}

/**
 * Sets the session pair on a JSON reply via the Fastify cookie API. Every
 * sign-in (password, passkey, sign-up) and refresh goes through here. The
 * cookies of older releases are cleared first, so the new ones win.
 */
export function setSessionCookies(
  reply: FastifyReply,
  { accessToken, refreshToken, keySecret }: SessionTokens,
  config: SessionCookieConfig = SESSION_COOKIES,
): void {
  const options = cookieOptions(config)
  // A sign-in sets or clears the data key cookie; a refresh leaves it.
  // And a sign-in opens on the user's own figures, never on the example.
  if (keySecret !== undefined) {
    setKeyCookie(reply, keySecret, config)
    setExampleCookie(reply, null, config)
  }
  clearLegacyCookies(reply, config)
    .cookie(config.access, accessToken, {
      ...options,
      maxAge: ACCESS_TOKEN_TTL_SECONDS,
    })
    .cookie(config.refresh, refreshToken, {
      ...options,
      maxAge: REFRESH_TOKEN_TTL_SECONDS,
    })
}

/** Logout: clears the session pair and the cookies of older releases. */
export function clearSessionCookies(
  reply: FastifyReply,
  config: SessionCookieConfig = SESSION_COOKIES,
): FastifyReply {
  const options = cookieOptions(config)
  return clearLegacyCookies(
    reply
      .clearCookie(config.access, options)
      .clearCookie(config.refresh, options)
      .clearCookie(config.key, options)
      .clearCookie(config.example, options),
    config,
  )
}
