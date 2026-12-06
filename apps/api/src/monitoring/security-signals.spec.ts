import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import {
  isRowSecurityRefusal,
  registerSecuritySignals,
  SecuritySignals,
  securitySignals,
  signalOfStatus,
  WINDOW_MINUTES,
} from './security-signals'

const T = Date.parse('2026-12-05T09:00:30Z')
const MINUTE = 60_000

describe('security signals (#570)', () => {
  it('sums each kind over the last 10 minutes and forgets older ones', () => {
    const signals = new SecuritySignals()
    signals.record('sign_in_failed', T)
    signals.record('sign_in_failed', T + 3 * MINUTE)
    signals.record('forbidden', T + 3 * MINUTE)
    expect(signals.window(T + 3 * MINUTE)).toMatchObject({
      sign_in_failed: 2,
      forbidden: 1,
      rls_refused: 0,
    })
    expect(signals.window(T + WINDOW_MINUTES * MINUTE).sign_in_failed).toBe(1)
    expect(
      signals.window(T + (WINDOW_MINUTES + 3) * MINUTE).sign_in_failed,
    ).toBe(0)
  })

  it('counts refused and failed answers by status', () => {
    expect(signalOfStatus(401)).toBe('unauthorized')
    expect(signalOfStatus(403)).toBe('forbidden')
    expect(signalOfStatus(429)).toBe('rate_limited')
    expect(signalOfStatus(503)).toBe('server_error')
    expect(signalOfStatus(404)).toBeNull()
    expect(signalOfStatus(200)).toBeNull()
  })

  it('recognises a row-level security refusal in a cause chain', () => {
    const postgres = Object.assign(new Error('row-level security'), {
      code: '42501',
    })
    expect(
      isRowSecurityRefusal(new Error('Failed query', { cause: postgres })),
    ).toBe(true)
    expect(
      isRowSecurityRefusal(Object.assign(new Error('x'), { code: '23505' })),
    ).toBe(false)
    expect(isRowSecurityRefusal(null)).toBe(false)
  })

  it('counts every 401, 403, 429 and 5xx a Fastify server answers', async () => {
    const app = Fastify()
    registerSecuritySignals(app)
    app.get('/status/:code', (request, reply) => {
      const { code } = request.params as { code: string }
      return reply.code(Number(code)).send({})
    })
    securitySignals.reset()
    for (const code of [200, 401, 401, 403, 404, 429, 500])
      await app.inject({ url: `/status/${code}` })
    expect(securitySignals.window()).toMatchObject({
      unauthorized: 2,
      forbidden: 1,
      rate_limited: 1,
      server_error: 1,
    })
    securitySignals.reset()
    await app.close()
  })
})
