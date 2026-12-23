import { describe, expect, it } from 'vitest'
import { NetworkUnavailableError } from '#/lib/network-error'
import { ApiRequestError } from '#/lib/queries'
import { SessionUnavailableError } from '#/lib/session-errors'
import { errorKindOf } from './error-kind'

describe('errorKindOf', () => {
  it.each([
    [new TypeError('Load failed'), 'offline'],
    [new NetworkUnavailableError(), 'offline'],
    [new ApiRequestError(null, null), 'offline'],
    [new ApiRequestError(400, 'Validation failed'), 'gone'],
    [new ApiRequestError(404, 'Not found'), 'gone'],
    [new ApiRequestError(403, 'Forbidden'), 'forbidden'],
    [new ApiRequestError(429, 'Too Many Requests'), 'limited'],
    [new ApiRequestError(502, 'API unreachable'), 'server'],
    [new ApiRequestError(503, null), 'server'],
    [new ApiRequestError(500, 'Internal server error'), 'unexpected'],
    [new Error('Internal detail'), 'unexpected'],
    [undefined, 'unexpected'],
  ])('%s → %s', (error, kind) => {
    expect(errorKindOf(error)).toBe(kind)
  })

  it('reads a failed session check, even once it lost its class in SSR', () => {
    for (const [status, kind] of [
      [0, 'server'],
      [503, 'server'],
      [429, 'limited'],
    ] as const) {
      const error = new SessionUnavailableError(status)
      expect(errorKindOf(error)).toBe(kind)
      expect(errorKindOf(new Error(error.message))).toBe(kind)
    }
  })
})
