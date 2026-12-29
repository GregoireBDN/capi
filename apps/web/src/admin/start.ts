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
 */
export const refusedOnPublicEdge = (request: Request) =>
  request.headers.get(EDGE_HEADER)?.trim().toLowerCase() === 'public'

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
