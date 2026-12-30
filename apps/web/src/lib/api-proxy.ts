import {
  REFRESH_COOKIES,
  REFRESH_PATH,
  findCookie,
  forgetRefreshes,
  parseCookieHeader,
  refreshSession,
} from '#/lib/server-session'
import type { ApiTarget } from '#/lib/server-session'
import { resolveClientIp, trustedProxies } from '#/lib/client-ip'
import type { TrustProxyFn } from '#/lib/client-ip'
import { EDGE_HEADER, SITE_HEADER, siteHeader } from '#/lib/forwarded'

/**
 * Same-origin gateway: the web server forwards `/api/*` to the API, so the
 * browser only ever talks to the web origin. Session cookies are therefore
 * first-party to the web app and reach the SSR guard on page requests.
 *
 * Wired as a TanStack Start server route (`routes/api/$.ts`) rather than a
 * build-time proxy rule so that (1) the target is read at runtime (`API_URL`)
 * and (2) the refresh endpoint shares the SSR guard's per-token deduplication
 * (`refreshSession`), so a client-side refresh racing a page reload can't trip
 * the API's reuse detection.
 */

/** Hop-by-hop headers (RFC 9110 §7.6.1) plus ones `fetch` recomputes. */
const DROPPED_REQUEST_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
  // The proxy has read the whole body already; `fetch` (undici) also refuses
  // the header outright, which curl sends for bodies over 1 MB (#201).
  'expect',
  // Let the API answer uncompressed: `fetch` would decode the body anyway.
  'accept-encoding',
  // Client-supplied forwarding headers: the proxy sets its own (see
  // `upstreamHeaders`), so a client can't choose the IP the API rate-limits.
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-proto',
  'x-forwarded-port',
  'x-real-ip',
  'forwarded',
  // Only the admin site's own server may say so (#1764).
  SITE_HEADER,
])

const DROPPED_RESPONSE_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  // `fetch` hands us a decoded body, so these no longer describe it.
  'content-encoding',
  'content-length',
  'set-cookie',
])

const LOGOUT_PATH = '/api/auth/logout'

/**
 * Largest request body the proxy forwards: the API's biggest accepted body is
 * an import file (`IMPORT_FILE_MAX_BYTES`, 5 MB in
 * `apps/api/src/imports/upload/multipart.ts`) plus a little multipart framing.
 * Anything bigger is refused with 413 before it is buffered, so an anonymous
 * request can't make the web process hold hundreds of MB (#173).
 */
export const PROXY_BODY_MAX_BYTES = 5 * 1024 * 1024 + 16 * 1024

/**
 * Largest body the API reads outside multipart uploads: Fastify's default
 * `bodyLimit` (1 MiB), which applies to every body it parses (JSON, text). The
 * API answers 413 as soon as it sees a bigger `Content-Length` and closes the
 * connection while the proxy is still uploading, which `fetch` reports as a
 * network error (502). So the proxy refuses those bodies itself, with the
 * API's message (#201).
 */
export const API_BODY_LIMIT_BYTES = 1024 * 1024

const TOO_LARGE = Symbol('too-large')

/** Only multipart uploads (`@fastify/multipart`) go past the API's bodyLimit. */
export function bodyLimitFor(contentType: string | null): number {
  const mediaType = contentType?.split(';', 1)[0].trim().toLowerCase()
  return mediaType === 'multipart/form-data'
    ? PROXY_BODY_MAX_BYTES
    : API_BODY_LIMIT_BYTES
}

function payloadTooLarge(limit: number): Response {
  return Response.json(
    limit === API_BODY_LIMIT_BYTES
      ? {
          // The API's own answer (`FST_ERR_CTP_BODY_TOO_LARGE`, in the
          // `AllExceptionsFilter` envelope).
          statusCode: 413,
          error: 'Payload Too Large',
          message: ['Request body is too large'],
        }
      : {
          statusCode: 413,
          error: 'Payload Too Large',
          message: [
            `Request body exceeds the ${Math.floor(limit / 1024 / 1024)} MB limit`,
          ],
        },
    { status: 413 },
  )
}

/**
 * Reads the request body, at most `max` bytes. A declared `Content-Length`
 * over the cap is refused without reading anything; a chunked body is read
 * until it goes over the cap, then the stream is cancelled.
 */
async function readCappedBody(
  request: Request,
  max = PROXY_BODY_MAX_BYTES,
): Promise<ArrayBuffer | typeof TOO_LARGE> {
  const declared = request.headers.get('content-length')
  if (declared !== null && Number(declared) > max) return TOO_LARGE
  if (!request.body) return new ArrayBuffer(0)

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel().catch(() => undefined)
      return TOO_LARGE
    }
    chunks.push(value)
  }
  const body = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }
  return body.buffer
}

/**
 * Headers for the API. `X-Forwarded-For` is rebuilt from scratch with only the
 * client IP (`resolveClientIp`): taken from the incoming header when the peer
 * is a trusted proxy (Caddy), the socket address otherwise. The API trusts it
 * because it comes from `web` (see `apps/api/src/config/trusted-proxies.ts`).
 */
function upstreamHeaders(
  request: Request,
  url: URL,
  clientIp?: string,
): Headers {
  const headers = new Headers()
  request.headers.forEach((value, name) => {
    if (!DROPPED_REQUEST_HEADERS.has(name)) headers.set(name, value)
  })
  if (clientIp) headers.set('x-forwarded-for', clientIp)
  headers.set('x-forwarded-host', url.host)
  headers.set('x-forwarded-proto', url.protocol.replace(/:$/, ''))
  for (const [name, value] of Object.entries(siteHeader()))
    headers.set(name, value)
  return headers
}

function downstreamResponse(upstream: Response): Response {
  const headers = new Headers()
  upstream.headers.forEach((value, name) => {
    if (!DROPPED_RESPONSE_HEADERS.has(name)) headers.set(name, value)
  })
  for (const cookie of upstream.headers.getSetCookie()) {
    headers.append('set-cookie', cookie)
  }
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  })
}

/** `Sec-Fetch-Site` values of a request made by the app's own pages. */
const SAME_ORIGIN_FETCH_SITES = new Set(['same-origin', 'none'])

/**
 * Whether a refresh may take the deduplicated shortcut (`refreshSession`),
 * which calls the API server-side without the browser's `Origin` and
 * `Sec-Fetch-Site`, so the API's same-origin check (#179,
 * `apps/api/src/common/http/same-origin.ts`) can't see where it came from
 * (#828). Only a request the API would let through whatever the app's origins
 * are takes it: `Sec-Fetch-Site` `same-origin` or `none` (the app's own
 * pages), or neither header (no page behind it: scripts, curl). Anything else
 * (`same-site`, `cross-site`, or an `Origin` without `Sec-Fetch-Site`) is
 * proxied like any other write, headers included, and the API decides: it
 * knows `APP_URL` and the admin host, the web server doesn't.
 */
function isPlainSameOriginRefresh(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite !== null)
    return SAME_ORIGIN_FETCH_SITES.has(fetchSite.toLowerCase())
  return request.headers.get('origin') === null
}

/** `POST /api/auth/refresh`, deduplicated with the SSR guard's refreshes. */
async function proxyRefresh(
  request: Request,
  target: ApiTarget,
): Promise<Response | null> {
  const refreshCookie = findCookie(
    parseCookieHeader(request.headers.get('cookie') ?? undefined),
    REFRESH_COOKIES,
  )
  // Without a token there is nothing to dedupe: let the API answer the 401.
  if (!refreshCookie) return null

  const outcome = await refreshSession(refreshCookie, target)
  const headers = new Headers()
  if (outcome.contentType) headers.set('content-type', outcome.contentType)
  for (const cookie of outcome.setCookies) headers.append('set-cookie', cookie)
  return new Response(outcome.body || null, { status: outcome.status, headers })
}

/**
 * Forwards `request` to the API.
 *
 * @param socketAddress the TCP peer of the request (`getRequestIP()` without
 *   `xForwardedFor`): the client, or Caddy in production.
 * @param trust which peers may set the client IP (`TRUSTED_PROXIES`).
 */
export async function proxyToApi(
  request: Request,
  target: ApiTarget,
  socketAddress?: string,
  trust: TrustProxyFn = trustedProxies(),
): Promise<Response> {
  const url = new URL(request.url)
  const clientIp = resolveClientIp(
    socketAddress,
    request.headers.get('x-forwarded-for'),
    trust,
  )

  if (
    request.method === 'POST' &&
    url.pathname === REFRESH_PATH &&
    isPlainSameOriginRefresh(request)
  ) {
    const response = await proxyRefresh(request, {
      ...target,
      clientIp,
      edge: request.headers.get(EDGE_HEADER) ?? undefined,
    })
    if (response) return response
  }
  if (url.pathname === LOGOUT_PATH) forgetRefreshes()

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD'
  const limit = bodyLimitFor(request.headers.get('content-type'))
  const body = hasBody ? await readCappedBody(request, limit) : undefined
  if (body === TOO_LARGE) return payloadTooLarge(limit)
  try {
    const upstream = await (target.fetch ?? fetch)(
      new URL(url.pathname + url.search, target.apiUrl),
      {
        method: request.method,
        headers: upstreamHeaders(request, url, clientIp),
        body,
        redirect: 'manual',
      },
    )
    return downstreamResponse(upstream)
  } catch {
    return Response.json(
      { statusCode: 502, message: 'API unreachable' },
      { status: 502 },
    )
  }
}
