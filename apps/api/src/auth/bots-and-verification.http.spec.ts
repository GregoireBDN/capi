import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { BREACHED_PASSWORD_MESSAGE } from '#/auth/breached-passwords/breached-passwords'
import { proofOfWork } from '#/auth/proof-of-work/proof-of-work.testing'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, adminAddress, usersTable } from '#/user/user.schema'

/**
 * Bots and email verification (#567, ADR 0010) through the real Nest +
 * Fastify stack on the test database: the public auth forms need a solved
 * proof of work (sign-in only after a failure), an account whose email is not
 * verified reaches no data, and a known leaked password is refused. Emails
 * are captured, never sent. Each test runs in a rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const EMAIL = 'owner@example.test'
const PASSWORD = 'synthetic-password-1'
/** In the shipped list (a common French one), and 13 characters long. */
const BREACHED = 'MotDePasse123'

describe.skipIf(!process.env.DATABASE_URL)(
  'Bots and email verification (HTTP, #567)',
  () => {
    let app: NestFastifyApplication
    let client: postgres.Sql
    let db: Db
    let currentTx: Db | undefined
    let jwt: JwtService
    let passwordHash: string
    const verifyUrls: string[] = []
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
          sendEmailVerification: (_to: string, url: string) => {
            verifyUrls.push(url)
            return Promise.resolve()
          },
          sendPasswordReset: (_to: string, url: string) => {
            resetUrls.push(url)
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
      jwt = app.get(JwtService, { strict: false })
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

    const call = (
      method: 'GET' | 'POST',
      url: string,
      {
        cookie,
        payload,
        ip,
      }: { cookie?: string; payload?: object; ip?: string } = {},
    ) =>
      app.inject({
        method,
        url,
        remoteAddress: ip ?? nextIp(),
        headers: cookie ? { cookie } : {},
        payload,
      })

    const session = (sub: string) =>
      `token=${jwt.sign({ sub, auth_time: Math.floor(Date.now() / 1000) })}`

    const message = (res: { json: () => unknown }) =>
      (res.json() as { message: string[] }).message

    async function inDb(fn: (tx: Db) => Promise<void>) {
      verifyUrls.length = 0
      resetUrls.length = 0
      await db
        .transaction(async (tx) => {
          currentTx = tx
          await fn(tx)
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    }

    const owner = async (tx: Db, verified: boolean) => {
      const [user] = await tx
        .insert(usersTable)
        .values({
          ...acceptedTerms(),
          email: EMAIL,
          name: 'Owner Test',
          passwordHash,
          emailVerifiedAt: verified ? new Date() : null,
        })
        .returning({ id: usersTable.id })
      return user.id
    }

    describe('proof of work', () => {
      it('is required to sign up, and a solved one serves once', async () => {
        await inDb(async () => {
          const body = { email: EMAIL, name: 'Owner Test', password: PASSWORD }
          const none = await call('POST', '/api/auth/register', {
            payload: body,
          })
          expect(none.statusCode).toBe(403)
          expect(message(none)).toEqual([AUTH_ERRORS.PROOF_OF_WORK_REQUIRED])

          const forged = await call('POST', '/api/auth/register', {
            payload: {
              ...body,
              proof: Buffer.from(
                JSON.stringify({
                  challenge: 'a'.repeat(64),
                  number: 1,
                  salt: `x?expires=${Math.floor(Date.now() / 1000) + 600}`,
                  signature: 'b'.repeat(64),
                }),
              ).toString('base64'),
            },
          })
          expect(forged.statusCode).toBe(403)

          const proof = await proofOfWork(app)
          const ok = await call('POST', '/api/auth/register', {
            payload: { ...body, proof },
          })
          expect(ok.statusCode, ok.body).toBe(201)

          // Replayed: refused before anything else is looked at.
          const again = await call('POST', '/api/auth/forgot-password', {
            payload: { email: EMAIL, proof },
          })
          expect(again.statusCode).toBe(403)
        })
      })

      it('is required for a forgotten password, known address or not (#733)', async () => {
        await inDb(async (tx) => {
          await owner(tx, true)
          for (const email of [EMAIL, 'nobody@example.test']) {
            const none = await call('POST', '/api/auth/forgot-password', {
              payload: { email },
            })
            expect(none.statusCode).toBe(403)
            const ok = await call('POST', '/api/auth/forgot-password', {
              payload: { email, proof: await proofOfWork(app) },
            })
            expect(ok.statusCode).toBe(200)
            expect(ok.json()).toEqual({ success: true })
          }
          await vi.waitFor(() => expect(resetUrls).toHaveLength(1))
        })
      })

      it('is required to resend the verification email', async () => {
        await inDb(async (tx) => {
          const id = await owner(tx, false)
          const none = await call('POST', '/api/auth/resend-verification', {
            cookie: session(id),
          })
          expect(none.statusCode).toBe(403)
          const ok = await call('POST', '/api/auth/resend-verification', {
            cookie: session(id),
            payload: { proof: await proofOfWork(app) },
          })
          expect(ok.statusCode, ok.body).toBe(200)
          expect(verifyUrls).toHaveLength(1)
        })
      })

      it('is not asked to sign in, until a failure for that email or address', async () => {
        await inDb(async (tx) => {
          await owner(tx, true)
          const ip = nextIp()
          const first = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL, password: PASSWORD },
            ip,
          })
          expect(first.statusCode).toBe(200)

          const wrong = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL, password: 'wrong-password-123' },
            ip,
          })
          expect(wrong.statusCode).toBe(401)

          // The right password, but from the same address: proof first.
          const blocked = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL, password: PASSWORD },
            ip,
          })
          expect(blocked.statusCode).toBe(403)
          expect(message(blocked)).toEqual([AUTH_ERRORS.PROOF_OF_WORK_REQUIRED])
          // The same email from another address too.
          const elsewhere = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL.toUpperCase(), password: PASSWORD },
          })
          expect(elsewhere.statusCode).toBe(403)

          const solved = await call('POST', '/api/auth/login', {
            payload: {
              email: EMAIL,
              password: PASSWORD,
              proof: await proofOfWork(app),
            },
            ip,
          })
          expect(solved.statusCode).toBe(200)
        })
      })
    })

    describe('email verification', () => {
      it('keeps an unverified account away from every data route', async () => {
        await inDb(async (tx) => {
          const id = await owner(tx, false)
          const cookie = session(id)

          const read = await call('GET', '/api/accounts', { cookie })
          expect(read.statusCode).toBe(403)
          expect(message(read)).toEqual([AUTH_ERRORS.EMAIL_NOT_VERIFIED])
          const write = await call('POST', '/api/accounts', {
            cookie,
            payload: { name: 'Compte fictif', type: 'checking' },
          })
          expect(write.statusCode).toBe(403)
          expect(message(write)).toEqual([AUTH_ERRORS.EMAIL_NOT_VERIFIED])

          // Who it is still answers: the web shows the waiting page.
          const me = await call('GET', '/api/auth/me', { cookie })
          expect(me.statusCode).toBe(200)
          expect(me.json()).toMatchObject({ emailVerifiedAt: null })
        })
      })

      it('opens the data once the emailed link is used, for the admin account too', async () => {
        await inDb(async (tx) => {
          const register = await call('POST', '/api/auth/register', {
            payload: {
              email: EMAIL,
              name: 'Owner Test',
              password: PASSWORD,
              proof: await proofOfWork(app),
            },
          })
          expect(register.statusCode, register.body).toBe(201)
          const users = await tx
            .select({
              id: usersTable.id,
              email: usersTable.email,
              emailVerifiedAt: usersTable.emailVerifiedAt,
            })
            .from(usersTable)
          expect(users.map((u) => u.emailVerifiedAt)).toEqual([null, null])
          expect(verifyUrls).toHaveLength(1)

          const ownerId = users.find((u) => u.email === EMAIL)!.id
          expect(
            (await call('GET', '/api/accounts', { cookie: session(ownerId) }))
              .statusCode,
          ).toBe(403)

          const token = new URL(verifyUrls[0]!).searchParams.get('token')!
          const verified = await call('POST', '/api/auth/verify-email', {
            payload: { token },
          })
          expect(verified.statusCode).toBe(200)

          const after = await tx
            .select({ emailVerifiedAt: usersTable.emailVerifiedAt })
            .from(usersTable)
            .where(eq(usersTable.email, adminAddress(EMAIL)))
          expect(after[0]!.emailVerifiedAt).toBeInstanceOf(Date)
          expect(
            (await call('GET', '/api/accounts', { cookie: session(ownerId) }))
              .statusCode,
          ).toBe(200)
        })
      })
    })

    describe('breached passwords', () => {
      it('refuses a known leaked password at sign-up, whatever its case', async () => {
        await inDb(async () => {
          const res = await call('POST', '/api/auth/register', {
            payload: {
              email: EMAIL,
              name: 'Owner Test',
              password: BREACHED,
              proof: await proofOfWork(app),
            },
          })
          expect(res.statusCode).toBe(400)
          expect(message(res)).toContain(BREACHED_PASSWORD_MESSAGE)
        })
      })

      it('refuses one on a reset too', async () => {
        await inDb(async () => {
          const res = await call('POST', '/api/auth/reset-password', {
            payload: { token: 'any-token', password: BREACHED },
          })
          expect(res.statusCode).toBe(400)
          expect(message(res)).toContain(BREACHED_PASSWORD_MESSAGE)
        })
      })
    })
  },
)
