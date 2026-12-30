import { createMiddleware, createStart } from '@tanstack/react-start'
import {
  cacheHeadersMiddleware,
  csrfMiddleware,
  securityHeadersMiddleware,
} from '#/start'
import { EDGE_HEADER } from '#/lib/server-session'

/**
 * The admin's site answers nothing from the internet (ADR 0010, #1682): Caddy
 * names the edge on every request, whatever the visitor sent.
 *
 * Like the API (`common/http/edge.ts`), it fails closed once the server says
 * every site sets the header (`EDGE_HEADER_REQUIRED=true`, #1749): then only
 * `tailnet`, alone, is served. Without the setting (dev, specs) a request
 * with no header, or another value, is served; `public` never is, even
 * beside another value (a rule that appends instead of replacing).
 */
export function refusedOnPublicEdge(
  request: Request,
  required = process.env.EDGE_HEADER_REQUIRED === 'true',
): boolean {
  const edges = (request.headers.get(EDGE_HEADER) ?? '')
    .split(',')
    .map((edge) => edge.trim().toLowerCase())
    .filter(Boolean)
  if (edges.includes('public')) return true
  return required && !(edges.length === 1 && edges[0] === 'tailnet')
}

const tailnetOnlyMiddleware = createMiddleware().server(({ next, request }) =>
  refusedOnPublicEdge(request)
    ? new Response('Not found', {
        status: 404,
        headers: { 'cache-control': 'no-store' },
      })
    : next(),
)

export const startInstance = createStart(() => ({
  requestMiddleware: [
    tailnetOnlyMiddleware,
    cacheHeadersMiddleware,
    securityHeadersMiddleware,
    csrfMiddleware,
  ],
}))
