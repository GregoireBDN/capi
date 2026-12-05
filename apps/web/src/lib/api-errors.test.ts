import { describe, expect, it } from 'vitest'
import { rateLimitMessage } from './api-errors'

const tooMany = (retryAfter?: string) =>
  new Response(null, {
    status: 429,
    headers: retryAfter ? { 'retry-after': retryAfter } : {},
  })

describe('rateLimitMessage', () => {
  it('says seconds under a minute', () => {
    expect(rateLimitMessage(tooMany('15'))).toBe(
      'Trop de tentatives. Réessayez dans 15 secondes.',
    )
    expect(rateLimitMessage(tooMany('1'))).toBe(
      'Trop de tentatives. Réessayez dans 1 seconde.',
    )
  })

  it('says minutes, rounded up, for the sign-in lock (#565)', () => {
    expect(rateLimitMessage(tooMany('900'))).toBe(
      'Trop de tentatives. Réessayez dans 15 minutes.',
    )
    expect(rateLimitMessage(tooMany('61'))).toBe(
      'Trop de tentatives. Réessayez dans 2 minutes.',
    )
    expect(rateLimitMessage(tooMany('60'))).toBe(
      'Trop de tentatives. Réessayez dans 1 minute.',
    )
  })

  it('stays vague without a delay', () => {
    expect(rateLimitMessage(tooMany())).toBe(
      'Trop de tentatives. Réessayez dans quelques instants.',
    )
  })
})
