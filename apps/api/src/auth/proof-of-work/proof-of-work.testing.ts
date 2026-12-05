import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import {
  type ProofOfWorkChallenge,
  solveProofOfWork,
} from '#/auth/proof-of-work/proof-of-work.service'

/**
 * A solved proof of work for an HTTP spec (#567), as the browser sends it:
 * a challenge from `GET /api/auth/proof-of-work`, then the number found.
 * Each address gets its own so the route's throttle never interferes.
 */
let next = 0
export async function proofOfWork(app: NestFastifyApplication) {
  next += 1
  const res = await app.inject({
    method: 'GET',
    url: '/api/auth/proof-of-work',
    remoteAddress: `198.51.100.${(next % 250) + 1}`,
  })
  if (res.statusCode !== 200)
    throw new Error(`proof-of-work challenge: ${res.statusCode}`)
  return solveProofOfWork(res.json<ProofOfWorkChallenge>())
}

const PROOF_ROUTES = new Set([
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/forgot-password',
  '/api/auth/resend-verification',
])

/**
 * The payload of a spec's request, with a solved proof added when the route
 * takes one and the spec did not set `proof` itself (`proof: undefined`
 * sends none).
 */
export async function withProofOfWork(
  app: NestFastifyApplication,
  url: string,
  payload: object | undefined,
): Promise<object | undefined> {
  if (!PROOF_ROUTES.has(url)) return payload
  if (payload && 'proof' in payload) return payload
  return { ...payload, proof: await proofOfWork(app) }
}
