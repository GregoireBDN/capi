import { APP_LINKS_PATH } from '#/lib/app-links'

/**
 * HTTP cache policy for every response produced by the web server itself
 * (SSR pages, server functions, the `/api` proxy). Static files (`/assets/*`
 * hashed bundles, icons, manifest, `sw.js`) are served by Nitro before the
 * TanStack Start handler runs, so they never reach this policy and keep their
 * own caching.
 *
 * But for the list of links the iPhone app opens (`lib/app-links.ts`), which
 * Apple's servers read, nothing the handler renders is public: signed-in pages carry financial data,
 * and `/auth`, `/reset-password`, `/verify-email` or `/` depend on the session
 * (redirects) or carry one-time tokens. So everything is `no-store`, which
 * also keeps pages out of the back/forward cache after logout. `/api` responses
 * mirror the API's own headers (`apps/api/src/common/http/no-store.ts`), so
 * responses the proxy builds itself (deduplicated refresh, 502) match.
 */
export type CacheHeaders = Readonly<Record<string, string>>

export const API_CACHE_HEADERS: CacheHeaders = {
  'cache-control': 'no-store',
  pragma: 'no-cache',
  expires: '0',
}

export const PAGE_CACHE_HEADERS: CacheHeaders = {
  'cache-control': 'private, no-store',
}

const APP_LINKS_CACHE_HEADERS: CacheHeaders = {
  'cache-control': 'public, max-age=3600',
}

/** True for the `/api` proxy, whose responses keep the API's own headers. */
export function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/')
}

export function cacheHeadersFor(pathname: string): CacheHeaders {
  if (pathname === APP_LINKS_PATH) return APP_LINKS_CACHE_HEADERS
  return isApiPath(pathname) ? API_CACHE_HEADERS : PAGE_CACHE_HEADERS
}

export function withCacheHeaders(
  response: Response,
  pathname: string,
): Response {
  return withHeaders(response, cacheHeadersFor(pathname))
}

/**
 * Sets `headers` on the response in place, so it keeps its identity (TanStack
 * reads extra properties off redirect responses). Responses with immutable
 * headers (`Response.redirect`, raw `fetch` results) are copied instead.
 */
export function withHeaders(
  response: Response,
  headers: Readonly<Record<string, string>>,
): Response {
  const entries = Object.entries(headers)
  try {
    for (const [name, value] of entries) response.headers.set(name, value)
    return response
  } catch {
    const copy = new Response(response.body, response)
    for (const [name, value] of entries) copy.headers.set(name, value)
    return copy
  }
}
