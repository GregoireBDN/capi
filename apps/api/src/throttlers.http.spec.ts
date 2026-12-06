import fastifyCookie from '@fastify/cookie'
import { Controller, Get, Post } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SESSION_COOKIES } from '#/auth/session-cookies'
import { ThrottlePerAccount } from '#/common/throttle/throttle-per-account.decorator'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { env } from '#/config/env'
import {
  ACCOUNT_LIMITS,
  SESSION_USER_THROTTLER,
  THROTTLE_LIMITS,
} from '#/throttle.config'
import { APP_THROTTLERS } from '#/throttlers'

/**
 * The app's buckets (#824) through Nest + Fastify, on two stand-in routes:
 * one session spread over many addresses is held back by its own bucket, the
 * heavy routes sooner, and an IPv6 client by its /64. No database: the
 * session bucket only reads the access JWT.
 */

@Controller('probe')
class ProbeController {
  @Get()
  plain() {
    return { ok: true }
  }

  @Post('heavy')
  @ThrottlePerAccount(ACCOUNT_LIMITS.fileReading)
  heavy() {
    return { ok: true }
  }
}

let n = 0
/** A new IPv4 address on every call. */
const nextIp = () => `198.51.${100 + (++n >> 8)}.${n & 0xff}`

function cookieOf(sub: string, secret = env.JWT_SECRET) {
  return `${SESSION_COOKIES.access}=${new JwtService({ secret }).sign({ sub })}`
}

describe('rate limits per account and per /64', () => {
  let app: NestFastifyApplication

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot({ throttlers: APP_THROTTLERS })],
      controllers: [ProbeController],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
    )
    await app.register(fastifyCookie)
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterAll(async () => {
    await app?.close()
  })

  const call = (
    method: 'GET' | 'POST',
    url: string,
    remoteAddress: string,
    cookie?: string,
  ) =>
    app.inject({
      method,
      url,
      remoteAddress,
      headers: cookie ? { cookie } : {},
    })

  async function statuses(times: number, send: () => ReturnType<typeof call>) {
    const codes: number[] = []
    for (let i = 0; i < times; i++) codes.push((await send()).statusCode)
    return codes
  }

  it('holds one session back whatever address it sends from', async () => {
    const cookie = cookieOf('user-many-addresses')
    const codes = await statuses(SESSION_USER_THROTTLER.limit + 5, () =>
      call('GET', '/probe', nextIp(), cookie),
    )
    expect(codes.slice(0, SESSION_USER_THROTTLER.limit)).not.toContain(429)
    expect(codes.slice(SESSION_USER_THROTTLER.limit)).toEqual(
      Array(5).fill(429),
    )
    // Another user is not held back by the first one's bucket.
    expect(
      (await call('GET', '/probe', nextIp(), cookieOf('another-user')))
        .statusCode,
    ).toBe(200)
  })

  it('holds a session back sooner on a heavy route', async () => {
    const cookie = cookieOf('user-heavy')
    const codes = await statuses(ACCOUNT_LIMITS.fileReading + 2, () =>
      call('POST', '/probe/heavy', nextIp(), cookie),
    )
    expect(codes.filter((code) => code === 429)).toHaveLength(2)
  })

  it('never counts a forged session in its user bucket', async () => {
    // Signed with another secret: skipped here (the JwtGuard answers 401),
    // so nobody can fill a victim's bucket from many addresses.
    const forged = cookieOf('victim', 'x'.repeat(40))
    const codes = await statuses(SESSION_USER_THROTTLER.limit + 5, () =>
      call('GET', '/probe', nextIp(), forged),
    )
    expect(codes).not.toContain(429)
    expect(
      (await call('GET', '/probe', nextIp(), cookieOf('victim'))).statusCode,
    ).toBe(200)
  })

  it('counts two IPv6 addresses of one /64 in one bucket', async () => {
    const codes = await statuses(THROTTLE_LIMITS.global + 2, () =>
      call('GET', '/probe', `2001:db8:5:6::${(++n).toString(16)}`),
    )
    expect(codes.filter((code) => code === 429)).toHaveLength(2)
    // The next /64 starts afresh.
    expect((await call('GET', '/probe', '2001:db8:5:7::1')).statusCode).toBe(
      200,
    )
  })
})
