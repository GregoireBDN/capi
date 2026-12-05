import {
  ForbiddenException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { seedDefaultCategories } from '#/categories/seed-default-categories'
import { env } from '#/config/env'
import { AuthService } from './auth.service'

// Sign-up seeds the new owner's categories (ADR 0009); covered by its own spec.
vi.mock('#/categories/seed-default-categories', () => ({
  seedDefaultCategories: vi.fn(),
}))
vi.mock('#/database/owner-scope', () => ({ setOwner: vi.fn() }))

// Mutable copy of the validated env, so tests can switch SMTP on and off.
vi.mock('#/config/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/env')>()
  return { ...actual, env: { ...actual.env } }
})

const mockDb: Record<string, ReturnType<typeof vi.fn>> = {
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  execute: vi.fn(),
  // Run the callback against the same stub, as if it were the transaction.
  transaction: vi.fn((cb: (tx: unknown) => unknown) => cb(mockDb)),
}

const mockEmail = {
  sendPasswordReset: vi.fn(),
  sendEmailVerification: vi.fn(),
}

const mockJwt = {
  sign: vi.fn(() => 'mock-token'),
  verify: vi.fn(() => ({ sub: 'user-id' })),
}

function buildChain(result: unknown[]) {
  const chain: Record<string, unknown> = {}
  chain.from = vi.fn(() => chain)
  chain.where = vi.fn(() => chain)
  chain.limit = vi.fn(() => chain)
  chain.returning = vi.fn(() => Promise.resolve(result))
  chain.values = vi.fn(() => chain)
  chain.set = vi.fn(() => chain)
  chain.then = (resolve: (v: unknown) => unknown) =>
    Promise.resolve(result).then(resolve)
  return chain
}

describe('AuthService', () => {
  let service: AuthService

  beforeEach(() => {
    vi.clearAllMocks()
    env.smtpEnabled = true
    // createSession dates the sign-in of a user who isn't suspended (#560).
    mockDb.update.mockReturnValue(buildChain([{ id: 'new-id' }]))
    service = new AuthService(
      { db: mockDb } as never,
      mockJwt as unknown as JwtService,
      mockEmail as never,
    )
    // The per-address counter (#565) has its own spec: it lets all through.
    service.lockout = {
      attempt: () => Promise.resolve({ allowed: true, attempt: 1 }),
      clear: () => Promise.resolve(),
    } as never
  })

  describe('isRegistrationOpen', () => {
    it('is open while no user exists', async () => {
      mockDb.select.mockReturnValue(buildChain([]))

      await expect(service.isRegistrationOpen()).resolves.toBe(true)
    })

    it('is closed once a user exists', async () => {
      mockDb.select.mockReturnValue(buildChain([{ id: 'owner-id' }]))

      await expect(service.isRegistrationOpen()).resolves.toBe(false)
    })
  })

  describe('register', () => {
    const dto = {
      email: 'new@test.com',
      name: 'New User',
      password: 'password123',
    }

    it('throws ForbiddenException when a user already exists', async () => {
      mockDb.select.mockReturnValue(buildChain([{ id: 'owner-id' }]))

      await expect(service.register(dto)).rejects.toThrow(ForbiddenException)
      expect(mockDb.transaction).not.toHaveBeenCalled()
      expect(mockDb.insert).not.toHaveBeenCalled()
      expect(mockEmail.sendEmailVerification).not.toHaveBeenCalled()
    })

    it('rejects when another sign-up wins the race (re-check under the lock)', async () => {
      mockDb.select
        .mockReturnValueOnce(buildChain([])) // pre-check: never claimed
        .mockReturnValueOnce(buildChain([])) // pre-check: empty table
        .mockReturnValueOnce(buildChain([{ id: 'claim-id' }])) // under the lock
      await expect(service.register(dto)).rejects.toThrow(ForbiddenException)
      expect(mockDb.execute).toHaveBeenCalledOnce() // advisory lock taken
      expect(mockDb.insert).not.toHaveBeenCalled()
    })

    it('creates the first account and returns an access + refresh token pair', async () => {
      mockDb.select.mockReturnValue(buildChain([]))
      mockDb.insert.mockReturnValue(
        buildChain([{ id: 'new-id', email: 'new@test.com' }]),
      )

      const tokens = await service.register(dto)

      expect(mockDb.transaction).toHaveBeenCalledOnce()
      expect(mockDb.execute).toHaveBeenCalledOnce()
      expect(seedDefaultCategories).toHaveBeenCalledWith(mockDb, 'new-id')
      expect(tokens.accessToken).toBe('mock-token')
      expect(tokens.refreshToken).toMatch(/^[a-f0-9]{64}$/) // 32 random bytes, hex
      expect(mockJwt.sign).toHaveBeenCalledWith(
        { sub: 'new-id', auth_time: expect.any(Number) },
        expect.any(Object),
      )
    })

    it('leaves the account unverified and sends a verification email when SMTP is on', async () => {
      mockDb.select.mockReturnValue(buildChain([]))
      const userChain = buildChain([{ id: 'new-id', email: 'new@test.com' }])
      const tokenChain = buildChain([])
      mockDb.insert.mockReturnValueOnce(userChain).mockReturnValue(tokenChain)

      await service.register(dto)

      expect(userChain.values).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'new@test.com',
          emailVerifiedAt: null,
        }),
      )
      expect(mockEmail.sendEmailVerification).toHaveBeenCalledOnce()
    })

    it('creates the owner already verified and sends no email when SMTP is off', async () => {
      env.smtpEnabled = false
      mockDb.select.mockReturnValue(buildChain([]))
      const userChain = buildChain([{ id: 'new-id', email: 'new@test.com' }])
      mockDb.insert.mockReturnValue(userChain)

      await service.register(dto)

      expect(userChain.values).toHaveBeenCalledWith(
        expect.objectContaining({ emailVerifiedAt: expect.any(Date) }),
      )
      expect(mockEmail.sendEmailVerification).not.toHaveBeenCalled()
    })
  })

  describe('getUser', () => {
    const unverified = {
      id: 'owner-id',
      email: 'owner@test.com',
      emailVerifiedAt: null,
    }

    it('returns the user unchanged when SMTP is on', async () => {
      mockDb.select.mockReturnValue(buildChain([unverified]))

      await expect(service.getUser('owner-id')).resolves.toEqual(unverified)
      expect(mockDb.update).not.toHaveBeenCalled()
    })

    it('marks an unverified owner verified when SMTP is off', async () => {
      env.smtpEnabled = false
      mockDb.select.mockReturnValue(buildChain([unverified]))
      const updateChain = buildChain([])
      mockDb.update.mockReturnValue(updateChain)

      const user = await service.getUser('owner-id')

      expect(user?.emailVerifiedAt).toBeInstanceOf(Date)
      expect(updateChain.set).toHaveBeenCalledWith({
        emailVerifiedAt: expect.any(Date),
      })
    })

    it('does not write for an already verified owner', async () => {
      env.smtpEnabled = false
      const verified = {
        ...unverified,
        emailVerifiedAt: new Date('2026-01-01'),
      }
      mockDb.select.mockReturnValue(buildChain([verified]))

      await expect(service.getUser('owner-id')).resolves.toEqual(verified)
      expect(mockDb.update).not.toHaveBeenCalled()
    })

    it('returns undefined for an unknown user', async () => {
      env.smtpEnabled = false
      mockDb.select.mockReturnValue(buildChain([]))

      await expect(service.getUser('missing')).resolves.toBeUndefined()
      expect(mockDb.update).not.toHaveBeenCalled()
    })
  })

  describe('login', () => {
    it('throws UnauthorizedException when user not found', async () => {
      mockDb.select.mockReturnValue(buildChain([]))

      await expect(
        service.login({ email: 'nobody@test.com', password: 'password123' }),
      ).rejects.toThrow(UnauthorizedException)
    })

    it('throws UnauthorizedException for accounts without a password', async () => {
      mockDb.select.mockReturnValue(
        buildChain([{ id: 'id', passwordHash: null }]),
      )

      await expect(
        service.login({
          email: 'nopassword@test.com',
          password: 'password123',
        }),
      ).rejects.toThrow(UnauthorizedException)
    })
  })

  describe('requestPasswordReset (#733)', () => {
    it('returns at once, even when the mailer never answers', () => {
      mockDb.select.mockReturnValue(
        buildChain([
          { id: 'user-id', email: 'user@test.com', passwordHash: 'hash' },
        ]),
      )
      mockDb.insert.mockReturnValue(buildChain([{}]))
      mockEmail.sendPasswordReset.mockReturnValueOnce(
        new Promise(() => undefined),
      )

      expect(
        service.requestPasswordReset({ email: 'user@test.com' }),
      ).toBeUndefined()
    })

    it('logs a failure without the address', async () => {
      mockDb.select.mockReturnValue(
        buildChain([
          { id: 'user-id', email: 'user@test.com', passwordHash: 'hash' },
        ]),
      )
      mockDb.insert.mockReturnValue(buildChain([{}]))
      mockEmail.sendPasswordReset.mockRejectedValueOnce(
        new Error('550 user@test.com refused'),
      )
      const warn = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined)

      service.requestPasswordReset({ email: 'user@test.com' })

      await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce())
      expect(JSON.stringify(warn.mock.calls)).not.toContain('user@test.com')
      warn.mockRestore()
    })
  })

  describe('forgotPassword', () => {
    it('does nothing silently when user not found', async () => {
      mockDb.select.mockReturnValue(buildChain([]))

      await expect(
        service.forgotPassword({ email: 'nobody@test.com' }),
      ).resolves.toBeUndefined()

      expect(mockEmail.sendPasswordReset).not.toHaveBeenCalled()
    })

    it('does nothing silently for an invited user (#546)', async () => {
      mockDb.select.mockReturnValue(
        buildChain([
          {
            id: 'id',
            email: 'nopassword@test.com',
            passwordHash: null,
            status: 'invited',
          },
        ]),
      )

      await service.forgotPassword({ email: 'nopassword@test.com' })

      expect(mockEmail.sendPasswordReset).not.toHaveBeenCalled()
    })

    it('lets a passkey-only account set a password by email (#546)', async () => {
      mockDb.select.mockReturnValue(
        buildChain([
          {
            id: 'user-id',
            email: 'passkey@test.com',
            passwordHash: null,
            status: 'active',
          },
        ]),
      )
      mockDb.update.mockReturnValue(buildChain([]))
      mockDb.insert.mockReturnValue(buildChain([]))

      await service.forgotPassword({ email: 'passkey@test.com' })

      expect(mockEmail.sendPasswordReset).toHaveBeenCalledOnce()
    })

    it('sends a reset email for password accounts', async () => {
      mockDb.select.mockReturnValue(
        buildChain([
          { id: 'user-id', email: 'user@test.com', passwordHash: 'hash' },
        ]),
      )
      mockDb.insert.mockReturnValue(buildChain([{}]))

      await service.forgotPassword({ email: 'user@test.com' })

      expect(mockEmail.sendPasswordReset).toHaveBeenCalledWith(
        'user@test.com',
        expect.stringContaining('/reset-password?token='),
      )
    })
  })
})
