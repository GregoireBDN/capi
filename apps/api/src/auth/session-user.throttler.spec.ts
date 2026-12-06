import { JwtService } from '@nestjs/jwt'
import { describe, expect, it } from 'vitest'
import { SESSION_COOKIES } from '#/auth/session-cookies'
import { env } from '#/config/env'
import { sessionUserOf } from './session-user.throttler'

const sign = (payload: object, secret = env.JWT_SECRET, expiresIn = 60) =>
  new JwtService({ secret }).sign(payload, { expiresIn })

const requestOf = (cookie?: string, authorization?: string) => ({
  headers: authorization ? { authorization } : {},
  cookies: cookie ? { [SESSION_COOKIES.access]: cookie } : {},
})

describe('sessionUserOf', () => {
  it("reads the user of a valid session's access JWT", () => {
    expect(sessionUserOf(requestOf(sign({ sub: 'u-1' })))).toBe('u-1')
  })

  it('counts nothing without a session, or with a forged or expired one', () => {
    expect(sessionUserOf(requestOf())).toBeNull()
    expect(
      sessionUserOf(requestOf(sign({ sub: 'u-1' }, 'y'.repeat(40)))),
    ).toBeNull()
    expect(
      sessionUserOf(requestOf(sign({ sub: 'u-1' }, env.JWT_SECRET, -10))),
    ).toBeNull()
    expect(sessionUserOf(requestOf(sign({ other: 1 })))).toBeNull()
  })

  it('leaves a request with an Authorization header to the token bucket', () => {
    const cookie = sign({ sub: 'u-1' })
    expect(sessionUserOf(requestOf(cookie, 'Bearer fin_pat_x'))).toBeNull()
    expect(sessionUserOf(requestOf(cookie, 'Basic abc'))).toBeNull()
  })
})
