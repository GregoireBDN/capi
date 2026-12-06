import { proofOfWork } from '#/auth/proof-of-work/proof-of-work.testing'
import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { JwtService } from '@nestjs/jwt'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AppModule } from '#/app.module'
import { passwordSignInAttemptsTable } from '#/auth/auth.schema'
import {
  emailKey,
  INSTANCE_FAILURES_ALERT_PER_MINUTE,
  InstanceFailureCounter,
  LOCK_AT_ATTEMPT,
  waitAfterAttempt,
} from '#/auth/sign-in-lockout'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { SecurityAlertsJob } from '#/monitoring/security-alerts.job'
import { securitySignals } from '#/monitoring/security-signals'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * Per-address password lockout (#565) through the real Nest + Fastify stack
 * on the test database. Every attempt comes from a new IP, so the per-IP
 * throttle never answers: what refuses is the per-address counter. Time is
 * moved by faking `Date` only. Emails are captured, never sent; each test
 * runs in a rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const EMAIL = 'owner@example.test'
const UNKNOWN = 'nobody@example.test'
const PASSWORD = 'synthetic-password-1'
const WRONG = 'wrong-synthetic-pw'
const NEW_PASSWORD = 'another-synthetic-pw'
const START = new Date('2026-12-05T09:00:00Z')

describe('lockout policy', () => {
  it('waits longer each time, then locks 15 minutes per attempt', () => {
    const waits = Array.from({ length: 12 }, (_, i) => waitAfterAttempt(i + 1))
    expect(waits).toEqual([
      0, 0, 0, 0, 15_000, 30_000, 60_000, 120_000, 240_000, 900_000, 900_000,
      900_000,
    ])
  })

  it('keeps no address: a keyed hash, the same whatever the case', () => {
    const key = emailKey(' Owner@Example.test ', 'secret')
    expect(key).toMatch(/^[0-9a-f]{64}$/)
    expect(key).toBe(emailKey('owner@example.test', 'secret'))
    expect(key).not.toBe(emailKey('owner@example.test', 'another secret'))
  })

  it('warns once a minute past the instance-wide threshold, with a count only', () => {
    const warn = vi.fn()
    const counter = new InstanceFailureCounter(warn)
    const t = START.getTime()
    for (let i = 0; i < INSTANCE_FAILURES_ALERT_PER_MINUTE; i++)
      counter.record(t)
    expect(warn).not.toHaveBeenCalled()
    counter.record(t)
    counter.record(t + 1_000)
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0][0]).not.toMatch(/@/)
    for (let i = 0; i <= INSTANCE_FAILURES_ALERT_PER_MINUTE; i++)
      counter.record(t + 60_000)
    expect(warn).toHaveBeenCalledTimes(2)
  })
})

describe.skipIf(!process.env.DATABASE_URL)('Password lockout (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let passwordHash: string
  const lockEmails: { to: string; url: string }[] = []
  const resetUrls: string[] = []

  beforeAll(async () => {
    passwordHash = await bcrypt.hash(PASSWORD, 4)
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({
        get db() {
          if (!currentTx) throw new Error('No test transaction is open')
          return currentTx
        },
        ping: () => Promise.resolve(),
      })
      .overrideProvider(EmailService)
      .useValue({
        sendEmailVerification: () => Promise.resolve(),
        sendPasswordReset: (_to: string, url: string) => {
          resetUrls.push(url)
          return Promise.resolve()
        },
        sendSignInLocked: (to: string, url: string) => {
          lockEmails.push({ to, url })
          return Promise.resolve()
        },
      })
      .compile()
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    )
    await app.register(fastifyCookie)
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    )
    app.setGlobalPrefix('api')
    await app.init()
    await app.getHttpAdapter().getInstance().ready()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  afterAll(async () => {
    await app?.close()
    await client?.end()
  })

  let ipCounter = 0
  const nextIp = () => {
    ipCounter += 1
    return `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  // After a failure the API asks a proof of work (#567): sent each time,
  // as the browser does, so only the lockout is under test here.
  const login = async (email: string, password: string) =>
    app.inject({
      method: 'POST',
      url: '/api/auth/login',
      remoteAddress: nextIp(),
      payload: { email, password, proof: await proofOfWork(app) },
    })

  let now = START.getTime()
  const at = (ms: number) => {
    now = ms
    vi.setSystemTime(new Date(ms))
  }
  const later = (ms: number) => at(now + ms)

  /** `n` wrong passwords, each once the previous wait is over; their codes. */
  async function fail(email: string, n: number): Promise<number[]> {
    const codes: number[] = []
    for (let i = 0; i < n; i++) {
      const res = await login(email, WRONG)
      codes.push(res.statusCode)
      later(LOCK_WAIT_PADDING + waitAfterAttempt(currentAttempt(codes)))
    }
    return codes
  }
  /** Attempts are numbered from 1; every one sent here is counted. */
  const currentAttempt = (codes: number[]) => codes.length
  const LOCK_WAIT_PADDING = 1_000

  async function withOwner(fn: (ctx: { id: string; tx: Db }) => Promise<void>) {
    lockEmails.length = 0
    resetUrls.length = 0
    vi.useFakeTimers({ toFake: ['Date'] })
    at(START.getTime())
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [user] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: EMAIL,
            name: 'Owner Test',
            passwordHash,
            emailVerifiedAt: new Date(),
          })
          .returning({ id: usersTable.id })
        await fn({ id: user.id, tx })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  it('locks after 10 failures from 10 different IPs, then the right password waits too', async () => {
    await withOwner(async () => {
      expect(await fail(EMAIL, LOCK_AT_ATTEMPT)).toEqual(
        Array(LOCK_AT_ATTEMPT).fill(401),
      )
      // `fail` waited out the last lock: lock again with one more.
      expect((await login(EMAIL, WRONG)).statusCode).toBe(401)

      const locked = await login(EMAIL, PASSWORD)
      expect(locked.statusCode).toBe(429)
      expect(Number(locked.headers['retry-after'])).toBe(900)

      // The owner is told once, at the 10th, with a working reset link.
      await vi.waitFor(() => expect(lockEmails).toHaveLength(1))
      expect(lockEmails[0].to).toBe(EMAIL)
      expect(lockEmails[0].url).toContain('/reset-password?token=')
    })
    // 12 sign-ins through HTTP: ~1 s alone, past 5 s under the full suite's load.
  }, 20_000)

  it('alerts the owner on a password spray, with counts only (#570)', async () => {
    await withOwner(async () => {
      securitySignals.reset()
      for (let i = 0; i < 25; i++) {
        const res = await login(`spray-${i}@example.test`, WRONG)
        expect(res.statusCode).toBe(401)
      }
      expect(securitySignals.window().sign_in_failed).toBe(25)

      const posts: { url: string; body: string }[] = []
      const job = new SecurityAlertsJob(
        securitySignals,
        { url: 'https://ntfy.example.test/capi-secret-topic' },
        'capi-staging.example.test',
        (async (url: string, init: RequestInit) => {
          posts.push({ url, body: String(init.body) })
          return new Response('{}', { status: 200 })
        }) as unknown as typeof fetch,
      )
      expect(await job.run()).toBe(true)
      // Once an hour per kind: the next minute stays quiet.
      expect(await job.run(Date.now() + 60_000)).toBe(false)

      expect(posts).toHaveLength(1)
      expect(posts[0].url).toBe('https://ntfy.example.test/')
      const sent = JSON.parse(posts[0].body) as Record<string, unknown>
      expect(sent.topic).toBe('capi-secret-topic')
      expect(sent.message).toContain('25 échecs de connexion')
      expect(posts[0].body).not.toMatch(/@|spray|198\.18/)
      securitySignals.reset()
    })
    // 25 sign-ins, each with its proof of work and a bcrypt check.
  }, 60_000)

  it('makes the next attempt wait from the 5th failure, whatever the IP', async () => {
    await withOwner(async () => {
      for (let i = 0; i < 4; i++) {
        expect((await login(EMAIL, WRONG)).statusCode).toBe(401)
      }
      expect((await login(EMAIL, WRONG)).statusCode).toBe(401)
      const waiting = await login(EMAIL, PASSWORD)
      expect(waiting.statusCode).toBe(429)
      expect(waiting.headers['retry-after']).toBe('15')
      later(15_000)
      expect((await login(EMAIL, PASSWORD)).statusCode).toBe(200)
    })
  })

  it('judges only the free attempts of a burst sent at once (#826)', async () => {
    await withOwner(async () => {
      const proofs = await Promise.all(
        Array.from({ length: 20 }, () => proofOfWork(app)),
      )
      const answers = await Promise.all(
        proofs.map((proof) =>
          app.inject({
            method: 'POST',
            url: '/api/auth/login',
            remoteAddress: nextIp(),
            payload: { email: EMAIL, password: WRONG, proof },
          }),
        ),
      )
      const statuses = answers.map((res) => res.statusCode)
      expect(statuses.filter((s) => s === 401)).toHaveLength(5)
      expect(statuses.filter((s) => s === 429)).toHaveLength(15)
    })
    // 20 proofs of work.
  }, 60_000)

  it('unlocks by time, and a success starts the count again', async () => {
    await withOwner(async ({ tx }) => {
      await fail(EMAIL, LOCK_AT_ATTEMPT)
      // `fail` already waited out the lock.
      expect((await login(EMAIL, PASSWORD)).statusCode).toBe(200)
      expect(await tx.select().from(passwordSignInAttemptsTable)).toEqual([])
      expect(await fail(EMAIL, 4)).toEqual([401, 401, 401, 401])
      expect((await login(EMAIL, PASSWORD)).statusCode).toBe(200)
    })
  })

  it('starts again after 24 hours without an attempt', async () => {
    await withOwner(async ({ tx }) => {
      await fail(EMAIL, 4)
      later(24 * 60 * 60_000 + 1)
      await fail(EMAIL, 1)
      const [row] = await tx.select().from(passwordSignInAttemptsTable)
      expect(row.attempts).toBe(1)
    })
  })

  it('unlocks with a new password from a reset link', async () => {
    await withOwner(async () => {
      for (let i = 0; i < LOCK_AT_ATTEMPT; i++) {
        later(waitAfterAttempt(i) + LOCK_WAIT_PADDING)
        await login(EMAIL, WRONG)
      }
      expect((await login(EMAIL, PASSWORD)).statusCode).toBe(429)
      await vi.waitFor(() => expect(lockEmails).toHaveLength(1))

      const token = new URL(lockEmails[0].url).searchParams.get('token')!
      const reset = await app.inject({
        method: 'POST',
        url: '/api/auth/reset-password',
        remoteAddress: nextIp(),
        payload: { token, password: NEW_PASSWORD },
      })
      expect(reset.statusCode, reset.body).toBe(200)
      expect((await login(EMAIL, NEW_PASSWORD)).statusCode).toBe(200)
    })
  })

  it('answers an unknown address exactly like a known one (no enumeration)', async () => {
    await withOwner(async () => {
      const known: { status: number; body: string; retry?: string }[] = []
      const unknown: typeof known = []
      for (let i = 0; i < 6; i++) {
        for (const [email, list] of [
          [EMAIL, known],
          [UNKNOWN, unknown],
        ] as const) {
          const res = await login(email, WRONG)
          list.push({
            status: res.statusCode,
            body: res.json<{ message: unknown }>().message as string,
            retry: res.headers['retry-after'] as string | undefined,
          })
        }
      }
      expect(unknown).toEqual(known)
      expect(known.map((r) => r.status)).toEqual([401, 401, 401, 401, 401, 429])
      // Only the account's owner is told, and only at the lock.
      expect(lockEmails).toEqual([])
    })
  })

  it('never stores the address', async () => {
    await withOwner(async ({ tx }) => {
      await login(EMAIL, WRONG)
      await login(UNKNOWN, WRONG)
      const rows = await tx.select().from(passwordSignInAttemptsTable)
      expect(rows.map((r) => r.emailKey).sort()).toEqual(
        [
          emailKey(EMAIL, env.JWT_SECRET),
          emailKey(UNKNOWN, env.JWT_SECRET),
        ].sort(),
      )
      expect(JSON.stringify(rows)).not.toContain('example.test')
    })
  })

  describe('the password typed again by a signed-in user (#827)', () => {
    /** A fresh session's cookies, from a password sign-in. */
    async function signIn(): Promise<string> {
      const res = await login(EMAIL, PASSWORD)
      expect(res.statusCode, res.body).toBe(200)
      const cookie = (name: string) =>
        res.cookies.filter((c) => c.name === name).at(-1)?.value
      return `token=${cookie('token')}; refresh_token=${cookie('refresh_token')}; data_key=${cookie('data_key') ?? ''}`
    }
    const changePassword = (cookie: string, currentPassword: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/change-password',
        remoteAddress: nextIp(),
        headers: { cookie },
        payload: { currentPassword, newPassword: NEW_PASSWORD },
      })
    const unlock = (cookie: string, password: string) =>
      app.inject({
        method: 'POST',
        url: '/api/auth/keys/unlock',
        remoteAddress: nextIp(),
        headers: { cookie },
        payload: { password },
      })

    it('counts wrong current passwords like sign-ins, and a waiting address cannot change it', async () => {
      await withOwner(async () => {
        const session = await signIn()
        const wrong: number[] = []
        for (let i = 0; i < 5; i++)
          wrong.push((await changePassword(session, WRONG)).statusCode)
        expect(wrong).toEqual([400, 400, 400, 400, 400])

        // The right one waits too, and so does a sign-in.
        const waiting = await changePassword(session, PASSWORD)
        expect(waiting.statusCode).toBe(429)
        expect(waiting.headers['retry-after']).toBe('15')
        expect((await login(EMAIL, PASSWORD)).statusCode).toBe(429)

        later(15_000)
        const changed = await changePassword(session, PASSWORD)
        expect(changed.statusCode, changed.body).toBe(200)
        expect((await login(EMAIL, NEW_PASSWORD)).statusCode).toBe(200)
      })
    })

    it('shares one count with sign-in, and locks with an email at the 10th', async () => {
      await withOwner(async ({ id }) => {
        // The waits outlast the fresh window: a new fresh token each time.
        const jwt = app.get(JwtService, { strict: false })
        const fresh = () =>
          `token=${jwt.sign({ sub: id, auth_time: Math.floor(Date.now() / 1000) })}`
        expect(await fail(EMAIL, 4)).toEqual([401, 401, 401, 401])
        for (let i = 5; i <= LOCK_AT_ATTEMPT; i++) {
          const res = await changePassword(fresh(), WRONG)
          expect(res.statusCode, res.body).toBe(400)
          if (i < LOCK_AT_ATTEMPT)
            later(LOCK_WAIT_PADDING + waitAfterAttempt(i))
        }
        const locked = await changePassword(fresh(), PASSWORD)
        expect(locked.statusCode).toBe(429)
        expect(Number(locked.headers['retry-after'])).toBe(900)
        expect((await login(EMAIL, PASSWORD)).statusCode).toBe(429)
        await vi.waitFor(() => expect(lockEmails).toHaveLength(1))
        expect(lockEmails[0].to).toBe(EMAIL)
      })
    }, 20_000)

    it('counts wrong passwords that open the data key, from any session', async () => {
      await withOwner(async () => {
        const session = await signIn()
        const wrong: number[] = []
        for (let i = 0; i < 5; i++)
          wrong.push((await unlock(session, WRONG)).statusCode)
        expect(wrong).toEqual([400, 400, 400, 400, 400])

        const waiting = await unlock(session, PASSWORD)
        expect(waiting.statusCode).toBe(429)
        expect(waiting.headers['retry-after']).toBe('15')

        later(15_000)
        const opened = await unlock(session, PASSWORD)
        expect(opened.statusCode, opened.body).toBe(200)
      })
    })

    it('starts the count again after the right current password', async () => {
      await withOwner(async ({ tx }) => {
        const session = await signIn()
        for (let i = 0; i < 3; i++)
          expect((await unlock(session, WRONG)).statusCode).toBe(400)
        expect((await unlock(session, PASSWORD)).statusCode).toBe(200)
        expect(await tx.select().from(passwordSignInAttemptsTable)).toEqual([])
      })
    })
  })

  describe('database rules', () => {
    const KEY = 'a'.repeat(64)
    const refuses = async (tx: Db, values: object) => {
      await expect(
        tx.transaction((sp) =>
          sp.insert(passwordSignInAttemptsTable).values({
            emailKey: KEY,
            attempts: 1,
            lastAttemptAt: START,
            ...values,
          }),
        ),
      ).rejects.toThrow()
    }

    it('refuses an address in clear, no attempt, and a wait before its attempt', async () => {
      await withOwner(async ({ tx }) => {
        await refuses(tx, { emailKey: 'owner@example.test' })
        await refuses(tx, { emailKey: 'A'.repeat(64) })
        await refuses(tx, { attempts: 0 })
        await refuses(tx, { blockedUntil: START })
        await tx.insert(passwordSignInAttemptsTable).values({
          emailKey: KEY,
          attempts: 1,
          lastAttemptAt: START,
          blockedUntil: new Date(START.getTime() + 1),
        })
        await refuses(tx, {})
        const rows = await tx
          .select()
          .from(passwordSignInAttemptsTable)
          .where(eq(passwordSignInAttemptsTable.emailKey, KEY))
        expect(rows).toHaveLength(1)
      })
    })
  })
})
