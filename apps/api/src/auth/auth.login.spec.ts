import { UnauthorizedException } from '@nestjs/common'
import type { JwtService } from '@nestjs/jwt'
import * as bcrypt from 'bcryptjs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthService } from './auth.service'

vi.mock('bcryptjs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('bcryptjs')>()
  return {
    ...actual,
    compare: vi.fn(() => Promise.resolve(false)),
    hash: vi.fn(() => Promise.resolve('$2a$10$synthetic-dummy-hash')),
  }
})

/** Select chain stub resolving to `rows`. */
const selectReturning = (rows: unknown[]) => {
  const chain: Record<string, unknown> = {}
  chain.from = () => chain
  chain.where = () => chain
  chain.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve(rows).then(resolve)
  return chain
}

describe('AuthService.login timing', () => {
  const db = { select: vi.fn() }
  const service = new AuthService(
    { db } as never,
    { sign: vi.fn() } as unknown as JwtService,
    {} as never,
  )

  // The per-address counter (#565) lets every attempt here through.
  const lockout = {
    attempt: vi.fn(() => Promise.resolve({ allowed: true, attempt: 1 })),
    clear: vi.fn(() => Promise.resolve()),
  }
  service.lockout = lockout as never

  beforeEach(() => vi.clearAllMocks())

  it('counts the attempt before any lookup, and refuses a waiting address without bcrypt', async () => {
    lockout.attempt.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 15,
    } as never)

    await expect(
      service.login({ email: 'owner@example.test', password: 'pw-pw-pw-pw' }),
    ).rejects.toMatchObject({ status: 429, retryAfterSeconds: 15 })

    expect(db.select).not.toHaveBeenCalled()
    expect(bcrypt.compare).not.toHaveBeenCalled()
  })

  it('runs bcrypt for an unknown email too, then refuses it like a wrong password', async () => {
    db.select.mockReturnValue(selectReturning([]))

    await expect(
      service.login({ email: 'nobody@example.test', password: 'whatever-pw' }),
    ).rejects.toThrow(UnauthorizedException)

    expect(bcrypt.compare).toHaveBeenCalledTimes(1)
    expect(bcrypt.compare).toHaveBeenCalledWith(
      'whatever-pw',
      '$2a$10$synthetic-dummy-hash',
    )
  })

  it('runs bcrypt once for a wrong password', async () => {
    db.select.mockReturnValue(
      selectReturning([{ id: 'user-1', passwordHash: '$2a$10$stored' }]),
    )

    await expect(
      service.login({ email: 'owner@example.test', password: 'wrong-pw' }),
    ).rejects.toThrow(UnauthorizedException)

    expect(bcrypt.compare).toHaveBeenCalledTimes(1)
    expect(bcrypt.compare).toHaveBeenCalledWith('wrong-pw', '$2a$10$stored')
    // Counted like an unknown address: one attempt, never cleared.
    expect(lockout.attempt).toHaveBeenCalledOnce()
    expect(lockout.clear).not.toHaveBeenCalled()
  })
})
