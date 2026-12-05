import type { IncomingHttpHeaders } from 'node:http'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { ErrorResponse } from '../filters/all-exceptions.filter'

/**
 * Which edge a request came in through (ADR 0010 §1, #568).
 *
 * Caddy sets `X-Capi-Edge` on every request it forwards, overwriting what the
 * client sent: `public` on the public listener of `capi.<domain>` (and on the
 * remote MCP host), `tailnet` on the tailnet sites (`admin.capi.<domain>`,
 * staging, the previews). The web proxy and the MCP adapter pass it on.
 *
 * The admin account works on the tailnet only. Two locks:
 * - Caddy's public site answers 404 on the admin pages and `/api/admin/*`;
 * - the API answers 404 on `/api/admin/*` from the `public` edge
 *   ({@link registerPublicEdgeFilter}), refuses to open a session for an
 *   admin there (`AuthService.createSession`) and refuses an admin's
 *   session or token there (`JwtGuard`).
 *
 * A request without the header, or with another value, counts as `tailnet`
 * (dev, specs, a server whose Caddy does not set it yet), unless
 * `EDGE_HEADER_REQUIRED=true`: then only `tailnet` is the tailnet, and
 * anything else counts as `public` (fail closed, once every site sets it).
 */
export type Edge = 'public' | 'tailnet'

export const EDGE_HEADER = 'x-capi-edge'

/** The edge named by the request's `X-Capi-Edge` header (see above). */
export function readEdge(
  headers: IncomingHttpHeaders | undefined,
  required = false,
): Edge {
  const raw = headers?.[EDGE_HEADER]
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase()
  if (value === 'public') return 'public'
  if (value === 'tailnet') return 'tailnet'
  return required ? 'public' : 'tailnet'
}

/** The admin API, refused from the public edge. */
export function isAdminPath(url: string): boolean {
  const path = url.split('?')[0].toLowerCase()
  return path === '/api/admin' || path.startsWith('/api/admin/')
}

/**
 * Answers 404 on `/api/admin/*` from the public edge (`onRequest`, before any
 * guard or body), as if the route did not exist: the same answer a non-admin
 * gets from `AdminGuard`.
 */
export function registerPublicEdgeFilter(
  fastify: FastifyInstance,
  required: boolean,
): void {
  fastify.addHook('onRequest', (request, reply, done) => {
    if (readEdge(request.headers, required) !== 'public') return done()
    if (!isAdminPath(request.url)) return done()
    void reply.code(404).send(notFound(request))
  })
}

function notFound(request: FastifyRequest): ErrorResponse {
  return {
    statusCode: 404,
    error: 'Not Found',
    message: [`Cannot ${request.method} ${request.url.split('?')[0]}`],
    requestId: String(request.id),
    timestamp: new Date().toISOString(),
    path: request.url.split('?')[0],
  }
}
