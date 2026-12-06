import fastifyCookie from '@fastify/cookie'
import { Logger, ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import type {
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/server'
import * as bcrypt from 'bcryptjs'
import { eq, isNull, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { createHash, randomBytes } from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import {
  passwordResetTokensTable,
  refreshTokensTable,
} from '#/auth/auth.schema'
import { SoftAuthenticator } from '#/auth/passkeys/testing/soft-authenticator'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { userKeysTable, userKeyWrappersTable } from './user-keys.schema'
import { UserKeysService } from './user-keys.service'

/**
 * The per-user data key (ADR 0011 B1, #745) through the real Nest + Fastify
 * stack and the test database: every way in opens the same key, the
 * database and the logs never hold it in clear, and a reset without the
 * recovery key warns before it makes a new one. Each test runs in a
 * rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')
const EMAIL = 'keys-owner@example.test'
const PASSWORD = 'correct horse battery staple'
const NEW_PASSWORD = 'another long synthetic password'

interface Session {
  cookie: string
  cookies: Record<string, string>
}

describe.skipIf(!process.env.DATABASE_URL)('Per-user data key (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let keys: UserKeysService
  let passwordHash: string

  beforeAll(async () => {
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
    keys = app.get(UserKeysService)
    passwordHash = await bcrypt.hash(PASSWORD, 4)
  })

  afterAll(async () => {
    await app?.close()
    await client?.end()
  })

  let ipCounter = 0
  const nextIp = () => {
    ipCounter += 1
    return `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  function call(
    method: 'GET' | 'POST',
    url: string,
    { cookie, payload }: { cookie?: string; payload?: object } = {},
  ) {
    return app.inject({
      method,
      url,
      remoteAddress: nextIp(),
      headers: cookie ? { cookie } : {},
      payload,
    })
  }

  function session(res: { cookies: { name: string; value: string }[] }) {
    const cookies = Object.fromEntries(
      res.cookies.filter((c) => c.value).map((c) => [c.name, c.value]),
    )
    return {
      cookies,
      cookie: Object.entries(cookies)
        .map(([name, value]) => `${name}=${value}`)
        .join('; '),
    }
  }

  async function asOwner(
    fn: (owner: { id: string; tx: Db }) => Promise<void>,
    role: 'user' | 'admin' = 'user',
  ) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [owner] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: EMAIL,
            name: 'Keys Owner',
            passwordHash,
            role,
            emailVerifiedAt: new Date(),
          })
          .returning({ id: usersTable.id })
        await fn({ id: owner.id, tx })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  async function login(password = PASSWORD): Promise<Session> {
    const res = await call('POST', '/api/auth/login', {
      payload: { email: EMAIL, password },
    })
    expect(res.statusCode, res.body).toBe(200)
    return session(res)
  }

  /** The data key the session holds, read the way the routes read it. */
  const keyOf = (userId: string, s: Session) =>
    keys.sessionDataKey(
      userId,
      s.cookies['refresh_token'],
      s.cookies['data_key'],
    )

  const status = async (s: Session) => {
    const res = await call('GET', '/api/auth/keys', { cookie: s.cookie })
    expect(res.statusCode, res.body).toBe(200)
    return res.json<{
      hasKey: boolean
      unlocked: boolean
      recoveryKey: string
      passkeysProtected: number
    }>()
  }

  async function newRecoveryKey(s: Session): Promise<string> {
    const res = await call('POST', '/api/auth/keys/recovery-key', {
      cookie: s.cookie,
    })
    expect(res.statusCode, res.body).toBe(200)
    return res.json<{ recoveryKey: string }>().recoveryKey
  }

  async function resetLink(tx: Db, userId: string): Promise<string> {
    const token = randomBytes(32).toString('hex')
    await tx.insert(passwordResetTokensTable).values({
      userId,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
    })
    return token
  }

  it('makes the key at the first password sign-in and opens the same one after', async () => {
    await asOwner(async (owner) => {
      const first = await login()
      expect(first.cookies['data_key']).toMatch(/^[A-Za-z0-9_-]{43}$/)
      const key = await keyOf(owner.id, first)
      expect(key).toHaveLength(32)
      expect(await status(first)).toMatchObject({
        hasKey: true,
        unlocked: true,
        recoveryKey: 'none',
      })

      const second = await login()
      expect((await keyOf(owner.id, second))!.equals(key!)).toBe(true)
      // The other session's cookie does not open this one's copy.
      expect(
        await keys.sessionDataKey(
          owner.id,
          second.cookies['refresh_token'],
          first.cookies['data_key'],
        ),
      ).toBeNull()
    })
  })

  it('never stores or logs the data key, the password or the session secret in clear', async () => {
    const logged: string[] = []
    const spies = (['log', 'warn', 'error', 'debug'] as const).map((level) =>
      vi
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          logged.push(JSON.stringify(args))
        }),
    )
    try {
      await asOwner(async (owner) => {
        const s = await login()
        const recovery = await newRecoveryKey(s)
        const key = (await keyOf(owner.id, s))!
        const rows = await owner.tx.execute(sql`
          select (select json_agg(k) from user_keys k)::text as keys,
                 (select json_agg(w) from user_key_wrappers w)::text as wrappers,
                 (select json_agg(r) from refresh_tokens r)::text as tokens`)
        const dump = JSON.stringify(rows) + logged.join('\n')
        for (const secret of [
          key.toString('hex'),
          key.toString('base64'),
          key.toString('base64url'),
          PASSWORD,
          recovery,
          recovery.replace(/-/g, ''),
          s.cookies['data_key'],
        ]) {
          expect(dump).not.toContain(secret)
        }
      })
    } finally {
      for (const spy of spies) spy.mockRestore()
    }
  })

  it('opens the same key with the recovery key, and asks for it to be typed back', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const key = (await keyOf(owner.id, s))!
      const recovery = await newRecoveryKey(s)
      expect(recovery).toMatch(
        /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/,
      )
      expect((await status(s)).recoveryKey).toBe('unconfirmed')

      const wrong = await call('POST', '/api/auth/keys/recovery-key/confirm', {
        cookie: s.cookie,
        payload: { recoveryKey: 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA' },
      })
      expect(wrong.statusCode).toBe(400)
      // Typed in lower case, without dashes: still read.
      const right = await call('POST', '/api/auth/keys/recovery-key/confirm', {
        cookie: s.cookie,
        payload: { recoveryKey: recovery.replace(/-/g, ' ').toLowerCase() },
      })
      expect(right.statusCode, right.body).toBe(200)
      expect(right.json()).toMatchObject({ recoveryKey: 'confirmed' })

      expect(
        (await keys.openWithRecoveryKey(owner.id, recovery)).equals(key),
      ).toBe(true)
      // A new recovery key replaces the old one.
      const next = await newRecoveryKey(s)
      await expect(
        keys.openWithRecoveryKey(owner.id, recovery),
      ).rejects.toThrow()
      expect((await keys.openWithRecoveryKey(owner.id, next)).equals(key)).toBe(
        true,
      )
    })
  })

  it('opens the same key with a passkey’s PRF output, and unlocks a session that could not', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const key = (await keyOf(owner.id, s))!
      const authenticator = new SoftAuthenticator()
      const prf = randomBytes(32).toString('base64url')

      const creation = await call(
        'POST',
        '/api/auth/passkeys/registration/options',
        { cookie: s.cookie },
      )
      const creationOptions =
        creation.json<PublicKeyCredentialCreationOptionsJSON>()
      expect(creationOptions.extensions).toMatchObject({
        prf: { eval: { first: expect.any(String) } },
      })
      const saved = await call(
        'POST',
        '/api/auth/passkeys/registration/verify',
        {
          cookie: s.cookie,
          payload: { response: authenticator.register(creationOptions), prf },
        },
      )
      expect(saved.statusCode, saved.body).toBe(201)
      expect((await status(s)).passkeysProtected).toBe(1)

      const signIn = async (prfOutput?: string) => {
        const options = await call(
          'POST',
          '/api/auth/passkeys/authentication/options',
        )
        const request = options.json<PublicKeyCredentialRequestOptionsJSON>()
        expect(request.extensions).toMatchObject({
          prf: { eval: { first: expect.any(String) } },
        })
        const res = await call(
          'POST',
          '/api/auth/passkeys/authentication/verify',
          {
            payload: {
              response: authenticator.authenticate(request),
              ...(prfOutput ? { prf: prfOutput } : {}),
            },
          },
        )
        expect(res.statusCode, res.body).toBe(200)
        return session(res)
      }

      const withPrf = await signIn(prf)
      expect((await keyOf(owner.id, withPrf))!.equals(key)).toBe(true)

      // A browser without PRF: signed in, but locked.
      const without = await signIn()
      expect(without.cookies['data_key']).toBeUndefined()
      expect(await status(without)).toMatchObject({
        hasKey: true,
        unlocked: false,
      })
      // A wrong PRF output opens nothing either.
      const wrongPrf = await signIn(randomBytes(32).toString('base64url'))
      expect(await keyOf(owner.id, wrongPrf)).toBeNull()

      const wrong = await call('POST', '/api/auth/keys/unlock', {
        cookie: without.cookie,
        payload: { password: 'not the password at all' },
      })
      expect(wrong.statusCode).toBe(400)
      const unlocked = await call('POST', '/api/auth/keys/unlock', {
        cookie: without.cookie,
        payload: { password: PASSWORD },
      })
      expect(unlocked.statusCode, unlocked.body).toBe(200)
      expect(unlocked.json()).toMatchObject({ unlocked: true })
      const after = session({
        cookies: [
          ...Object.entries(without.cookies).map(([name, value]) => ({
            name,
            value,
          })),
          ...unlocked.cookies,
        ],
      })
      expect((await keyOf(owner.id, after))!.equals(key)).toBe(true)
    })
  })

  it('hands the key on to a passkey sign-in made from a session that holds it (#789)', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const key = (await keyOf(owner.id, s))!
      const authenticator = new SoftAuthenticator()
      // A passkey saved without a PRF output: it cannot open the key alone.
      const creation = await call(
        'POST',
        '/api/auth/passkeys/registration/options',
        { cookie: s.cookie },
      )
      const saved = await call(
        'POST',
        '/api/auth/passkeys/registration/verify',
        {
          cookie: s.cookie,
          payload: {
            response: authenticator.register(
              creation.json<PublicKeyCredentialCreationOptionsJSON>(),
            ),
          },
        },
      )
      expect(saved.statusCode, saved.body).toBe(201)
      expect((await status(s)).passkeysProtected).toBe(0)

      const signIn = async ({
        cookie,
        prf,
      }: { cookie?: string; prf?: string } = {}) => {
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
              ...(prf ? { prf } : {}),
            },
          },
        )
        expect(res.statusCode, res.body).toBe(200)
        return session(res)
      }

      // From a browser with no session: locked, as before.
      expect(await keyOf(owner.id, await signIn())).toBeNull()

      // From the session that holds the key (the vault's fresh sign-in).
      const again = await signIn({ cookie: s.cookie })
      expect((await keyOf(owner.id, again))!.equals(key)).toBe(true)

      // The cookie alone, without its refresh token, hands nothing on.
      const cookieOnly = await signIn({
        cookie: `data_key=${s.cookies['data_key']}`,
      })
      expect(await keyOf(owner.id, cookieOnly)).toBeNull()

      // With a PRF output, the passkey opens the key from then on.
      const prf = randomBytes(32).toString('base64url')
      const protectedNow = await signIn({ cookie: again.cookie, prf })
      expect((await keyOf(owner.id, protectedNow))!.equals(key)).toBe(true)
      expect((await status(protectedNow)).passkeysProtected).toBe(1)
      const alone = await signIn({ prf })
      expect((await keyOf(owner.id, alone))!.equals(key)).toBe(true)
    })
  })

  it('keeps the key through a refresh and drops the session’s copy at logout', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const key = (await keyOf(owner.id, s))!
      const refreshed = await call('POST', '/api/auth/refresh', {
        cookie: s.cookie,
      })
      expect(refreshed.statusCode).toBe(200)
      const renewed = session(refreshed)
      // A refresh leaves the data key cookie as it is.
      expect(renewed.cookies['data_key']).toBeUndefined()
      const next = {
        ...renewed,
        cookies: { ...renewed.cookies, data_key: s.cookies['data_key'] },
      }
      expect((await keyOf(owner.id, next))!.equals(key)).toBe(true)

      await call('POST', '/api/auth/logout', {
        cookie: `refresh_token=${renewed.cookies['refresh_token']}`,
      })
      const left = await owner.tx
        .select({ sessionKey: refreshTokensTable.sessionKey })
        .from(refreshTokensTable)
        .where(eq(refreshTokensTable.userId, owner.id))
      expect(left.every((row) => row.sessionKey === null)).toBe(true)
    })
  })

  it('wraps the key again when the password changes', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      const key = (await keyOf(owner.id, s))!
      const res = await call('POST', '/api/auth/change-password', {
        cookie: s.cookie,
        payload: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
      })
      expect(res.statusCode, res.body).toBe(200)
      const again = await login(NEW_PASSWORD)
      expect((await keyOf(owner.id, again))!.equals(key)).toBe(true)
    })
  })

  describe('forgotten password', () => {
    const reset = (token: string, body: object = {}) =>
      call('POST', '/api/auth/reset-password', {
        payload: { token, password: NEW_PASSWORD, ...body },
      })

    it('warns before anything happens, then makes a new key', async () => {
      await asOwner(async (owner) => {
        const s = await login()
        const key = (await keyOf(owner.id, s))!
        const token = await resetLink(owner.tx, owner.id)

        const warned = await reset(token)
        expect(warned.statusCode).toBe(400)
        expect(warned.json().message).toEqual(['Recovery key needed'])
        // Nothing happened: the link still works, the old password too.
        await login()

        const done = await reset(token, { loseEncryptedText: true })
        expect(done.statusCode, done.body).toBe(200)
        const after = await login(NEW_PASSWORD)
        const replaced = (await keyOf(owner.id, after))!
        expect(replaced).toHaveLength(32)
        expect(replaced.equals(key)).toBe(false)
      })
    })

    it('keeps the key with the recovery key, and refuses a wrong one', async () => {
      await asOwner(async (owner) => {
        const s = await login()
        const key = (await keyOf(owner.id, s))!
        const recovery = await newRecoveryKey(s)
        const token = await resetLink(owner.tx, owner.id)

        const wrong = await reset(token, {
          recoveryKey: 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA',
        })
        expect(wrong.statusCode).toBe(400)

        const done = await reset(token, { recoveryKey: recovery })
        expect(done.statusCode, done.body).toBe(200)
        const after = await login(NEW_PASSWORD)
        expect((await keyOf(owner.id, after))!.equals(key)).toBe(true)
      })
    })

    it('needs nothing from a user who has no key yet', async () => {
      await asOwner(async (owner) => {
        const token = await resetLink(owner.tx, owner.id)
        const done = await reset(token)
        expect(done.statusCode, done.body).toBe(200)
      })
    })
  })

  it('gives an admin account no data key (#704)', async () => {
    await asOwner(async (owner) => {
      const s = await login()
      expect(s.cookies['data_key']).toBeUndefined()
      expect(await status(s)).toMatchObject({ hasKey: false, unlocked: false })
      const [row] = await owner.tx
        .select()
        .from(userKeysTable)
        .where(eq(userKeysTable.userId, owner.id))
      expect(row).toBeUndefined()
    }, 'admin')
  })

  describe('database rules', () => {
    const refused = async (tx: Db, write: (tx: Db) => Promise<unknown>) => {
      await expect(
        tx.transaction(async (inner) => {
          await write(inner)
        }),
      ).rejects.toThrow()
    }

    it('refuses a key in clear and keys for an admin', async () => {
      await asOwner(async (owner) => {
        await refused(owner.tx, (tx) =>
          tx.insert(userKeysTable).values({
            userId: owner.id,
            publicKey: 'x',
            wrappedPrivateKey: 'clear private key',
          }),
        )
        await owner.tx
          .update(usersTable)
          .set({ role: 'admin' })
          .where(eq(usersTable.id, owner.id))
        await refused(owner.tx, (tx) =>
          tx.insert(userKeysTable).values({
            userId: owner.id,
            publicKey: 'x',
            wrappedPrivateKey: 'uk:v1:a:b',
          }),
        )
      })
    })

    it('refuses a wrapper in clear, a second password wrapper, and another user’s passkey', async () => {
      await asOwner(async (owner) => {
        await login()
        const base = {
          userId: owner.id,
          salt: 's',
          kdf: 'hkdf-sha256',
          wrappedKey: 'uk:v1:a:b',
        }
        await refused(owner.tx, (tx) =>
          tx
            .insert(userKeyWrappersTable)
            .values({ ...base, kind: 'recovery', wrappedKey: 'clear' }),
        )
        await refused(owner.tx, (tx) =>
          tx.insert(userKeyWrappersTable).values({ ...base, kind: 'password' }),
        )
        await refused(owner.tx, (tx) =>
          tx.insert(userKeyWrappersTable).values({ ...base, kind: 'passkey' }),
        )
        const [other] = await owner.tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'other-keys@example.test',
            name: 'Other',
          })
          .returning({ id: usersTable.id })
        const [theirs] = await owner.tx
          .insert(schema.webauthnCredentialsTable)
          .values({
            userId: other.id,
            credentialId: 'synthetic-credential',
            publicKey: 'x',
            deviceType: 'singleDevice',
            name: 'Other',
          })
          .returning({ id: schema.webauthnCredentialsTable.id })
        await refused(owner.tx, (tx) =>
          tx
            .insert(userKeyWrappersTable)
            .values({ ...base, kind: 'passkey', passkeyId: theirs.id }),
        )
      })
    })

    it('drops a session’s copy when its token is revoked, whatever the write', async () => {
      await asOwner(async (owner) => {
        await login()
        await owner.tx
          .update(refreshTokensTable)
          .set({ revokedAt: new Date() })
          .where(eq(refreshTokensTable.userId, owner.id))
        const rows = await owner.tx
          .select({ sessionKey: refreshTokensTable.sessionKey })
          .from(refreshTokensTable)
          .where(eq(refreshTokensTable.userId, owner.id))
        expect(rows.length).toBeGreaterThan(0)
        expect(rows.every((row) => row.sessionKey === null)).toBe(true)
        // A live session never holds the key in clear.
        await login()
        await refused(owner.tx, (tx) =>
          tx
            .update(refreshTokensTable)
            .set({ sessionKey: 'clear key' })
            .where(isNull(refreshTokensTable.revokedAt)),
        )
      })
    })
  })
})
