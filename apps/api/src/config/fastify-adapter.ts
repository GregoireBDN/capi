import { FastifyAdapter } from '@nestjs/platform-fastify'
import { env } from './env'
import { genReqId } from './logger'
import { compileTrustedProxies } from './trusted-proxies'

/**
 * Body types the API never reads (#825). Both are « simple » cross-site
 * requests: a form on another site can send them with no preflight. Nest adds
 * a form parser and Fastify a text one by default; without a parser, Fastify
 * answers 415. The API reads `application/json` and, on the upload routes,
 * `multipart/form-data` (`imports/upload/multipart.ts`); the remote MCP
 * adapter turns the OAuth clients' form posts into JSON before they get here.
 */
export const REFUSED_BODY_TYPES = [
  'application/x-www-form-urlencoded',
  'text/plain',
] as const

/**
 * Nest's Fastify adapter without the body parsers above. Nest registers its
 * parsers when the application initialises (`registerParserMiddleware`), so
 * they are removed right after, before Fastify is ready.
 */
class JsonBodiesFastifyAdapter extends FastifyAdapter {
  override registerParserMiddleware(prefix?: string, rawBody?: boolean): void {
    super.registerParserMiddleware(prefix, rawBody)
    const fastify = this.getInstance()
    for (const type of REFUSED_BODY_TYPES) {
      if (fastify.hasContentTypeParser(type)) {
        fastify.removeContentTypeParser(type)
      }
    }
  }
}

/** The Fastify adapter the API boots with (`main.ts`). */
export function createFastifyAdapter(
  trustedProxies: string[] = env.TRUSTED_PROXIES,
): FastifyAdapter {
  return new JsonBodiesFastifyAdapter({
    // Honour an inbound x-request-id (or mint one) as Fastify's req.id, which
    // nestjs-pino surfaces as `reqId` on every log line for the request.
    genReqId,
    // `request.ip` (rate limits, logs) comes from `X-Forwarded-For` only when
    // the peer is a trusted proxy, i.e. the web server (`trusted-proxies.ts`).
    trustProxy: compileTrustedProxies(trustedProxies),
  })
}
