import type { IncomingHttpHeaders } from 'node:http'
import type { FastifyInstance } from 'fastify'
import type { ErrorResponse } from '../filters/all-exceptions.filter'

/**
 * The phone app is not updated when the API is (#1500): an installed app
 * keeps its code until its owner takes the next one. Each app names the
 * contract it was built for, a whole number, in `X-Capi-App-Contract`
 * (`apps/mobile/src/lib/contract.ts`). The API serves every contract from
 * {@link MIN_APP_CONTRACT} up and answers 426 below it, on every route, so
 * that an old app says « update » instead of failing somewhere.
 *
 * Raise it only when the API stops serving what an older app sends or reads,
 * and never in the release that brings the app's new code: rule and steps in
 * `docs/domain/mobile/builds.md`.
 */
export const MIN_APP_CONTRACT = 1

export const APP_CONTRACT_HEADER = 'x-capi-app-contract'

/** What the 426 says, read by the app and by nobody else. */
export const APP_UPDATE_REQUIRED = 'app_update_required'

const UPGRADE_REQUIRED = 426

/**
 * The contract a request names, or null: the web app, the MCP and access
 * tokens send none, and a value that is not a whole number counts as none.
 */
export function readAppContract(
  headers: IncomingHttpHeaders | undefined,
): number | null {
  const raw = headers?.[APP_CONTRACT_HEADER]
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim()
  return value && /^[0-9]{1,6}$/.test(value) ? Number(value) : null
}

/**
 * Answers 426 to an app older than `minimum` (`onRequest`, before any guard
 * or body): nothing of the request is read or written.
 */
export function registerAppContractCheck(
  fastify: FastifyInstance,
  minimum = MIN_APP_CONTRACT,
): void {
  fastify.addHook('onRequest', (request, reply, done) => {
    const contract = readAppContract(request.headers)
    if (contract === null || contract >= minimum) return done()
    const path = request.url.split('?')[0]
    const body: ErrorResponse = {
      statusCode: UPGRADE_REQUIRED,
      error: 'Upgrade Required',
      message: [APP_UPDATE_REQUIRED],
      requestId: String(request.id),
      timestamp: new Date().toISOString(),
      path,
    }
    void reply.code(UPGRADE_REQUIRED).send(body)
  })
}
