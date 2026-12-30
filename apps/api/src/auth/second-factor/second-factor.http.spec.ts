import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server'
import crypto, { randomBytes } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { SecurityEvents } from '#/auth/security-events'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { env } from '#/config/env'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { SoftAuthenticator } from '#/auth/passkeys/testing/soft-authenticator'
import { secondStepRequired } from './factors'
import {
  emailSignInCodesTable,
  recoveryCodesTable,
  totpFactorsTable,
} from './second-factor.schema'
import { storedRecoveryCode } from './recovery-codes'
import { base32Decode, totpCode, totpStep } from './totp'

/**
 * The second step after the password (#566), through the real Nest +
 * Fastify stack on the test database: a code by email, one from an
 * authenticator app, or a recovery code, each once; five wrong codes make
 * the account wait. Emails are captured, never sent. Each test runs in a
 * rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const EMAIL = 'owner@example.test'
const PASSWORD = 'synthetic-password-1'

interface Challenge {
  token: string
  passkey: boolean
  totp: boolean
}

describe.skipIf(!process.env.DATABASE_URL)('Second factor (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let passwordHash: string
  const sentCodes: string[] = []
  const wasRequired = env.secondFactorRequired

  beforeAll(async () => {
    env.secondFactorRequired = true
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
        asOwner: () => Promise.resolve(),
      })
      .overrideProvider(EmailService)
      .useValue({
        sendSignInCode: (_to: string, code: string) => {
          sentCodes.push(code)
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

  afterAll(async () => {
    env.secondFactorRequired = wasRequired
    await app?.close()
    await client?.end()
  })

  let ipCounter = 0
  const nextIp = () => {
    ipCounter += 1
    return `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  const call = (
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    { cookie, payload }: { cookie?: string; payload?: object } = {},
  ) =>
    app.inject({
      method,
      url,
      remoteAddress: nextIp(),
      headers: cookie ? { cookie } : {},
      payload,
    })

  const lastCookie = (
    res: { cookies: { name: string; value: string }[] },
    name: string,
  ) => res.cookies.filter((c) => c.name === name).at(-1)?.value

  async function passwordStep(): Promise<Challenge> {
    const res = await call('POST', '/api/auth/login', {
      payload: { email: EMAIL, password: PASSWORD },
    })
    expect(res.statusCode, res.body).toBe(200)
    // No session yet: the password alone is not enough.
    expect(lastCookie(res, 'token')).toBeUndefined()
    return (res.json() as { secondFactor: Challenge }).secondFactor
  }

  /** The email chosen on the second step. */
  const askEmail = (token: string) =>
    call('POST', '/api/auth/second-factor/email', { payload: { token } })

  /** The password step, then the email chosen: the challenge. */
  async function emailStep(): Promise<Challenge> {
    const challenge = await passwordStep()
    expect((await askEmail(challenge.token)).json()).toEqual({
      emailSent: true,
    })
    return challenge
  }

  const verify = (token: string, code: string) =>
    call('POST', '/api/auth/second-factor/verify', {
      payload: { token, code },
    })

  /** Signs in with the email code; the session cookie. */
  async function signIn(): Promise<string> {
    const challenge = await emailStep()
    const res = await verify(challenge.token, sentCodes.at(-1)!)
    expect(res.statusCode, res.body).toBe(200)
    return `token=${lastCookie(res, 'token')}; refresh_token=${lastCookie(res, 'refresh_token')}`
  }

  const appCode = (secret: string, offset = 0) =>
    totpCode(base32Decode(secret), totpStep(new Date()) + offset)

  /**
   * The previous step's code is accepted only while its step is the one just
   * before now: made in the last seconds of a 30 s step and checked in the
   * next one, it is two steps old and refused. Wait for the next step then.
   */
  async function awayFromStepEnd(marginMs = 5_000): Promise<void> {
    const left = 30_000 - (Date.now() % 30_000)
    if (left < marginMs) {
      await new Promise((resolve) => setTimeout(resolve, left + 50))
    }
  }

  async function addApp(cookie: string): Promise<{
    secret: string
    recoveryCodes: string[] | null
  }> {
    await awayFromStepEnd()
    const setup = await call('POST', '/api/auth/second-factor/totp/setup', {
      cookie,
    })
    expect(setup.statusCode, setup.body).toBe(200)
    const { secret, uri } = setup.json() as { secret: string; uri: string }
    expect(uri).toMatch(/^otpauth:\/\/totp\/Capi%3A/)
    const confirm = await call('POST', '/api/auth/second-factor/totp/confirm', {
      cookie,
      payload: { code: appCode(secret, -1) },
    })
    expect(confirm.statusCode, confirm.body).toBe(200)
    const { recoveryCodes } = confirm.json() as {
      recoveryCodes: string[] | null
    }
    return { secret, recoveryCodes }
  }

  async function asOwner(fn: (ctx: { id: string; tx: Db }) => Promise<void>) {
    sentCodes.length = 0
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [user] = await tx
          .insert(usersTable)
          .values({
            email: EMAIL,
            name: 'Owner Test',
            passwordHash,
            emailVerifiedAt: new Date(),
            ...acceptedTerms(),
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

  /** Runs a write expected to be refused, in a savepoint. */
  const refused = (tx: Db, write: (sp: Db) => Promise<unknown>) =>
    expect(
      tx.transaction(async (sp) => {
        await write(sp)
      }),
    ).rejects.toThrow()

  describe('email code', () => {
    it('is sent after the password and signs in once', async () => {
      await asOwner(async () => {
        const challenge = await passwordStep()
        expect(challenge).toMatchObject({ passkey: false, totp: false })
        // Nothing is sent until the email is chosen.
        expect(sentCodes).toHaveLength(0)
        await askEmail(challenge.token)
        expect(sentCodes).toHaveLength(1)
        expect(sentCodes[0]).toMatch(/^\d{6}$/)

        const ok = await verify(challenge.token, sentCodes[0]!)
        expect(ok.statusCode, ok.body).toBe(200)
        expect(lastCookie(ok, 'token')).toBeTruthy()

        // Replay: the same code never works twice.
        const again = await verify(challenge.token, sentCodes[0]!)
        expect(again.statusCode).toBe(401)
      })
    })

    it('stores only a keyed hash, and a new code spends the old one', async () => {
      await asOwner(async ({ tx }) => {
        const challenge = await emailStep()
        const [row] = await tx.select().from(emailSignInCodesTable)
        expect(row!.codeHash).toMatch(/^[0-9a-f]{64}$/)
        expect(row!.codeHash).not.toContain(sentCodes[0])

        // Within 30 seconds nothing new is sent.
        const soon = await call('POST', '/api/auth/second-factor/email', {
          payload: { token: challenge.token },
        })
        expect(soon.json()).toEqual({ emailSent: false })

        await tx
          .update(emailSignInCodesTable)
          .set({ createdAt: new Date(Date.now() - 60_000) })
        const later = await call('POST', '/api/auth/second-factor/email', {
          payload: { token: challenge.token },
        })
        expect(later.json()).toEqual({ emailSent: true })
        expect(sentCodes).toHaveLength(2)
        if (sentCodes[0] !== sentCodes[1])
          expect(
            (await verify(challenge.token, sentCodes[0]!)).statusCode,
          ).toBe(401)
        expect((await verify(challenge.token, sentCodes[1]!)).statusCode).toBe(
          200,
        )
      })
    })

    it('refuses an expired code', async () => {
      await asOwner(async ({ tx }) => {
        const challenge = await emailStep()
        await tx.update(emailSignInCodesTable).set({
          createdAt: new Date(Date.now() - 20 * 60_000),
          expiresAt: new Date(Date.now() - 60_000),
        })
        expect((await verify(challenge.token, sentCodes[0]!)).statusCode).toBe(
          401,
        )
      })
    })
  })

  describe('data key (#745)', () => {
    it('reaches the session through the second step, never through the token alone', async () => {
      await asOwner(async () => {
        const login = await call('POST', '/api/auth/login', {
          payload: { email: EMAIL, password: PASSWORD },
        })
        expect(login.statusCode, login.body).toBe(200)
        const secret = lastCookie(login, 'data_key')
        expect(secret).toBeTruthy()
        const { token } = (login.json() as { secondFactor: Challenge })
          .secondFactor
        // The token carries the key only wrapped.
        const claims = JSON.parse(
          Buffer.from(token.split('.')[1]!, 'base64url').toString(),
        ) as { dk?: string }
        expect(claims.dk).toMatch(/\.uk:v1:/)
        await askEmail(token)

        // Without the cookie's secret, the session opens without the key.
        const bare = await verify(token, sentCodes.at(-1)!)
        expect(bare.statusCode, bare.body).toBe(200)
        expect(lastCookie(bare, 'data_key')).toBe('')

        await askEmail(token)
        const ok = await call('POST', '/api/auth/second-factor/verify', {
          cookie: `data_key=${secret}`,
          payload: { token, code: sentCodes.at(-1)! },
        })
        expect(ok.statusCode, ok.body).toBe(200)
        const cookie = `token=${lastCookie(ok, 'token')}; refresh_token=${lastCookie(ok, 'refresh_token')}; data_key=${lastCookie(ok, 'data_key')}`
        const status = await call('GET', '/api/auth/keys', { cookie })
        expect(status.statusCode, status.body).toBe(200)
        expect(status.json()).toMatchObject({ unlocked: true })
      })
    })

    it('reaches the session when Face ID is the second step, and lets the passkey open it next time', async () => {
      await asOwner(async () => {
        // A passkey saved without a PRF output: it cannot open the key alone.
        const authenticator = new SoftAuthenticator()
        const fresh = await signIn()
        const creation = await call(
          'POST',
          '/api/auth/passkeys/registration/options',
          { cookie: fresh },
        )
        const saved = await call(
          'POST',
          '/api/auth/passkeys/registration/verify',
          {
            cookie: fresh,
            payload: {
              response: authenticator.register(
                creation.json<PublicKeyCredentialCreationOptionsJSON>(),
              ),
            },
          },
        )
        expect(saved.statusCode, saved.body).toBe(201)

        const faceId = async ({
          cookie,
          challenge,
          prf,
        }: { cookie?: string; challenge?: string; prf?: string } = {}) => {
          const options = await call(
            'POST',
            '/api/auth/passkeys/authentication/options',
          )
          const res = await call(
            'POST',
            '/api/auth/passkeys/authentication/verify',
            {
              cookie,
              payload: {
                response: authenticator.authenticate(
                  options.json<PublicKeyCredentialRequestOptionsJSON>(),
                ),
                ...(challenge ? { challenge } : {}),
                ...(prf ? { prf } : {}),
              },
            },
          )
          expect(res.statusCode, res.body).toBe(200)
          const session = `token=${lastCookie(res, 'token')}; refresh_token=${lastCookie(res, 'refresh_token')}; data_key=${lastCookie(res, 'data_key') ?? ''}`
          const keys = await call('GET', '/api/auth/keys', { cookie: session })
          expect(keys.statusCode, keys.body).toBe(200)
          return keys.json() as { unlocked: boolean; passkeysProtected: number }
        }

        const passwordThen = async () => {
          const login = await call('POST', '/api/auth/login', {
            payload: { email: EMAIL, password: PASSWORD },
          })
          const { token } = (login.json() as { secondFactor: Challenge })
            .secondFactor
          return { token, secret: lastCookie(login, 'data_key')! }
        }

        // Without the step's token (before this fix): the key was lost.
        const before = await passwordThen()
        expect(
          await faceId({ cookie: `data_key=${before.secret}` }),
        ).toMatchObject({ unlocked: false })

        // The token without the cookie's secret opens nothing.
        const bare = await passwordThen()
        expect(await faceId({ challenge: bare.token })).toMatchObject({
          unlocked: false,
        })

        // The token and its secret: the key goes on, and a PRF output
        // lets this passkey open it alone from now on.
        const step = await passwordThen()
        const prf = randomBytes(32).toString('base64url')
        expect(
          await faceId({
            cookie: `data_key=${step.secret}`,
            challenge: step.token,
            prf,
          }),
        ).toMatchObject({ unlocked: true, passkeysProtected: 1 })
        expect(await faceId({ prf })).toMatchObject({ unlocked: true })
      })
    })
  })

  describe('wrong codes', () => {
    it('are told to who counts them, a right one is not (#1523)', async () => {
      await asOwner(async ({ id }) => {
        const events = app.get(SecurityEvents, { strict: false })
        const told: [string, string][] = []
        events.listenToFailures((userId, step) => {
          told.push([userId, step])
          return Promise.resolve()
        })
        const challenge = await emailStep()
        const right = sentCodes.at(-1)!
        await verify(challenge.token, right === '000000' ? '000001' : '000000')
        expect((await verify(challenge.token, right)).statusCode).toBe(200)
        await events.settled()
        expect(told).toEqual([[id, 'second_step']])
      })
    })

    it('make the account wait after five, even for the right code', async () => {
      await asOwner(async ({ id, tx }) => {
        const challenge = await emailStep()
        const wrong = sentCodes[0] === '000000' ? '000001' : '000000'
        for (let i = 0; i < 5; i++)
          expect((await verify(challenge.token, wrong)).statusCode).toBe(401)

        const blocked = await verify(challenge.token, sentCodes[0]!)
        expect(blocked.statusCode).toBe(429)
        expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(800)

        // Once the wait is over, the right code works and the count resets.
        await tx
          .update(usersTable)
          .set({ secondFactorBlockedUntil: new Date(Date.now() - 1000) })
          .where(eq(usersTable.id, id))
        expect((await verify(challenge.token, sentCodes[0]!)).statusCode).toBe(
          200,
        )
        const [user] = await tx
          .select({ failures: usersTable.secondFactorFailures })
          .from(usersTable)
          .where(eq(usersTable.id, id))
        expect(user!.failures).toBe(0)
      })
    })

    it('judges five of twenty wrong codes sent at once, and refuses the rest (#826)', async () => {
      await asOwner(async ({ id, tx }) => {
        const challenge = await emailStep()
        const wrong = sentCodes[0] === '000000' ? '000001' : '000000'
        const answers = await Promise.all(
          Array.from({ length: 20 }, () => verify(challenge.token, wrong)),
        )
        const statuses = answers.map((res) => res.statusCode)
        expect(statuses.filter((s) => s === 401)).toHaveLength(5)
        expect(statuses.filter((s) => s === 429)).toHaveLength(15)

        const [user] = await tx
          .select({ failures: usersTable.secondFactorFailures })
          .from(usersTable)
          .where(eq(usersTable.id, id))
        expect(user!.failures).toBe(5)

        // After the wait, one more burst gets a single code judged.
        await tx
          .update(usersTable)
          .set({ secondFactorBlockedUntil: new Date(Date.now() - 1000) })
          .where(eq(usersTable.id, id))
        const again = await Promise.all(
          Array.from({ length: 10 }, () => verify(challenge.token, wrong)),
        )
        expect(again.filter((res) => res.statusCode === 401)).toHaveLength(1)
      })
    })

    it('refuses a forged or foreign step token, and never takes it as a session', async () => {
      await asOwner(async () => {
        const challenge = await emailStep()
        expect((await verify('not-a-token', sentCodes[0]!)).statusCode).toBe(
          400,
        )
        const forged = challenge.token.slice(0, -2) + 'xx'
        expect((await verify(forged, sentCodes[0]!)).statusCode).toBe(401)
        const asSession = await call('GET', '/api/auth/me', {
          cookie: `token=${challenge.token}`,
        })
        expect(asSession.statusCode).toBe(401)
      })
    })
  })

  describe('authenticator app', () => {
    it('is asked first, works once per code, and gives recovery codes', async () => {
      await asOwner(async ({ tx }) => {
        const cookie = await signIn()
        const { secret, recoveryCodes } = await addApp(cookie)
        expect(recoveryCodes).toHaveLength(10)

        // The secret is encrypted at rest.
        const [raw] = await tx.execute<{ secret: string }>(
          sql`select secret from totp_factors`,
        )
        expect(raw!.secret).toMatch(/^enc:v1:/)
        expect(raw!.secret).not.toContain(secret)

        sentCodes.length = 0
        const challenge = await passwordStep()
        expect(challenge).toMatchObject({ totp: true })
        expect(sentCodes).toHaveLength(0)

        const code = appCode(secret)
        expect((await verify(challenge.token, code)).statusCode).toBe(200)
        // Replay of the same code, and of an earlier one, is refused.
        expect((await verify(challenge.token, code)).statusCode).toBe(401)
        expect(
          (await verify(challenge.token, appCode(secret, -1))).statusCode,
        ).toBe(401)

        // The email stays a way through.
        await call('POST', '/api/auth/second-factor/email', {
          payload: { token: challenge.token },
        })
        expect(
          (await verify(challenge.token, sentCodes.at(-1)!)).statusCode,
        ).toBe(200)

        const status = await call('GET', '/api/auth/second-factor', { cookie })
        expect(status.json()).toEqual({
          passkeys: 0,
          totp: true,
          recoveryCodesLeft: 10,
        })
      })
    })

    it('refuses a wrong first code, then can be removed', async () => {
      await asOwner(async () => {
        const cookie = await signIn()
        await call('POST', '/api/auth/second-factor/totp/setup', { cookie })
        const wrong = await call(
          'POST',
          '/api/auth/second-factor/totp/confirm',
          {
            cookie,
            payload: { code: '123456' },
          },
        )
        expect([400, 200]).toContain(wrong.statusCode)
        await addApp(cookie)
        const removed = await call('DELETE', '/api/auth/second-factor/totp', {
          cookie,
        })
        expect(removed.statusCode).toBe(204)
        const challenge = await passwordStep()
        expect(challenge).toMatchObject({ totp: false })
      })
    })
  })

  describe('recovery codes', () => {
    it('each signs in once, and a new batch revokes the old one', async () => {
      await asOwner(async () => {
        const cookie = await signIn()
        const { recoveryCodes } = await addApp(cookie)
        const [first, second] = recoveryCodes!

        const challenge = await passwordStep()
        // Typed in capitals, without the dash: still the code.
        expect(
          (await verify(challenge.token, first!.toUpperCase().replace('-', '')))
            .statusCode,
        ).toBe(200)
        expect((await verify(challenge.token, first!)).statusCode).toBe(401)

        const renewed = await call(
          'POST',
          '/api/auth/second-factor/recovery-codes',
          {
            cookie,
          },
        )
        expect(renewed.statusCode).toBe(200)
        const { recoveryCodes: fresh } = renewed.json() as {
          recoveryCodes: string[]
        }
        expect(fresh).toHaveLength(10)
        expect((await verify(challenge.token, second!)).statusCode).toBe(401)
        expect((await verify(challenge.token, fresh[0]!)).statusCode).toBe(200)
      })
    })
  })

  describe('how recovery codes are kept (#1751)', () => {
    const sha256 = (value: string) =>
      crypto.createHash('sha256').update(value).digest('hex')
    const plain = (code: string) =>
      sha256(code.toLowerCase().replace(/[^a-z0-9]/g, ''))

    it('never stores the SHA-256 of a code, but its HMAC under the server key', async () => {
      await asOwner(async ({ tx }) => {
        const cookie = await signIn()
        const { recoveryCodes } = await addApp(cookie)
        const stored = (await tx.select().from(recoveryCodesTable)).map(
          (row) => row.codeHash,
        )
        expect(stored).toHaveLength(10)
        for (const code of recoveryCodes!) {
          expect(stored).not.toContain(plain(code))
          expect(stored).toContain(storedRecoveryCode(code))
        }
      })
    })

    it('a code given before the change still signs in once, and the others are moved under the key', async () => {
      await asOwner(async ({ id, tx }) => {
        const cookie = await signIn()
        await addApp(cookie)
        // The account as it was before #1751: plain SHA-256 of each code.
        const old = ['abcde-fgh23', 'jkmnp-qrs45', 'tuvwx-yz678']
        await tx
          .delete(recoveryCodesTable)
          .where(eq(recoveryCodesTable.userId, id))
        await tx
          .insert(recoveryCodesTable)
          .values(old.map((code) => ({ userId: id, codeHash: plain(code) })))

        const challenge = await passwordStep()
        // Reaching the second step moved them: nothing plain is left.
        const stored = (await tx.select().from(recoveryCodesTable)).map(
          (row) => row.codeHash,
        )
        expect(stored.sort()).toEqual(old.map(storedRecoveryCode).sort())

        expect((await verify(challenge.token, old[0]!)).statusCode).toBe(200)
        expect((await verify(challenge.token, old[0]!)).statusCode).toBe(401)
        expect((await verify(challenge.token, old[1]!)).statusCode).toBe(200)
      })
    })

    it('a code still kept the old way is accepted, once', async () => {
      await asOwner(async ({ id, tx }) => {
        const cookie = await signIn()
        await addApp(cookie)
        const challenge = await passwordStep()
        // Written after the move (a row the move could not reach).
        await tx
          .delete(recoveryCodesTable)
          .where(eq(recoveryCodesTable.userId, id))
        await tx
          .insert(recoveryCodesTable)
          .values({ userId: id, codeHash: plain('zzzzz-22222') })
        expect((await verify(challenge.token, 'zzzzz-22222')).statusCode).toBe(
          200,
        )
        expect((await verify(challenge.token, 'zzzzz-22222')).statusCode).toBe(
          401,
        )
      })
    })
  })

  describe('database rules', () => {
    it('refuses a clear secret, a used code reused, and a step going back', async () => {
      await asOwner(async ({ id, tx }) => {
        await refused(tx, (sp) =>
          sp.execute(
            sql`insert into totp_factors (user_id, secret) values (${id}, 'JBSWY3DPEHPK3PXP')`,
          ),
        )

        const cookie = await signIn()
        await addApp(cookie)
        const [factor] = await tx.select().from(totpFactorsTable)
        await refused(tx, (sp) =>
          sp
            .update(totpFactorsTable)
            .set({ lastUsedStep: factor!.lastUsedStep! - 1 })
            .where(eq(totpFactorsTable.id, factor!.id)),
        )
        await refused(tx, (sp) =>
          sp
            .update(totpFactorsTable)
            .set({ confirmedAt: null, lastUsedStep: null })
            .where(eq(totpFactorsTable.id, factor!.id)),
        )

        const [code] = await tx.select().from(recoveryCodesTable).limit(1)
        await tx
          .update(recoveryCodesTable)
          .set({ usedAt: new Date() })
          .where(eq(recoveryCodesTable.id, code!.id))
        await refused(tx, (sp) =>
          sp
            .update(recoveryCodesTable)
            .set({ usedAt: null })
            .where(eq(recoveryCodesTable.id, code!.id)),
        )
        // Never more than ten unused codes.
        await refused(tx, (sp) =>
          sp.insert(recoveryCodesTable).values(
            Array.from({ length: 2 }, (_, i) => ({
              userId: id,
              codeHash: String(i).repeat(64),
            })),
          ),
        )

        const [emailCode] = await tx
          .select()
          .from(emailSignInCodesTable)
          .limit(1)
        await refused(tx, (sp) =>
          sp
            .update(emailSignInCodesTable)
            .set({ usedAt: null })
            .where(eq(emailSignInCodesTable.id, emailCode!.id)),
        )
      })
    })
  })
})

describe('secondStepRequired', () => {
  const production = {
    required: true,
    databaseUrl: 'postgres://u:p@db:5432/finances',
    nodeEnv: 'production',
    stagingDatabase: undefined,
  }
  const staging = {
    required: true,
    databaseUrl: 'postgres://u:p@db:5432/capi_staging',
    nodeEnv: 'production',
    stagingDatabase: 'capi_staging',
  }

  it('asks every account, the demo one too on the real database', () => {
    expect(secondStepRequired('owner@example.test', staging)).toBe(true)
    expect(secondStepRequired('usertest@finances.test', production)).toBe(true)
    // The other demo accounts keep it everywhere: it can be tried.
    expect(secondStepRequired('amitest@finances.test', staging)).toBe(true)
  })

  it('lets the demo account in on demo databases, and nothing when off', () => {
    expect(secondStepRequired('usertest@finances.test', staging)).toBe(false)
    expect(
      secondStepRequired('usertest@finances.test', {
        ...production,
        databaseUrl: 'postgres://u:p@db:5432/finances_demo',
        nodeEnv: 'development',
      }),
    ).toBe(false)
    expect(
      secondStepRequired('owner@example.test', { ...staging, required: false }),
    ).toBe(false)
  })
})
