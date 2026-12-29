import { withProofOfWork } from '#/auth/proof-of-work/proof-of-work.testing'
import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { refreshTokensTable } from '#/auth/auth.schema'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { hashAccessToken } from '#/auth/access-tokens/access-tokens.service'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { adminAuditTable } from './admin-audit.schema'

/**
 * The admin page (#560) through the real Nest + Fastify stack and the test
 * database, the API reading as `capi_app` (row-level security on): a user
 * gets 404 on every admin route, the admin sees counts and never data, a
 * suspended user loses their sessions and tokens at once and can't sign in,
 * every action is in the journal. Synthetic users only; each test rolls back.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const PASSWORD = 'un mot de passe assez long'
const TOKEN = `fin_pat_${'a'.repeat(43)}`

interface World {
  tx: Db
  adminId: string
  userId: string
  admin: string
  user: string
}

describe.skipIf(!process.env.DATABASE_URL)('Admin users (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let jwt: JwtService
  let passwordHash: string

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
        enabled: false,
        from: null,
        sendEmailVerification: () => Promise.resolve(),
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
  function call(
    method: 'GET' | 'POST' | 'DELETE',
    url: string,
    {
      cookie,
      bearer,
      payload,
    }: { cookie?: string; bearer?: string; payload?: object } = {},
  ) {
    ipCounter += 1
    const remoteAddress = `198.51.100.${(ipCounter % 250) + 1}`
    return withProofOfWork(app, url, payload).then((body) =>
      app.inject({
        method,
        url,
        remoteAddress,
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        },
        payload: body,
      }),
    )
  }

  /** A session cookie; `fresh: false` signed in an hour ago. */
  const session = (sub: string, fresh = true) =>
    `token=${jwt.sign({
      sub,
      auth_time: Math.floor(Date.now() / 1000) - (fresh ? 0 : 3600),
    })}`

  async function inWorld(fn: (world: World) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [admin, user] = await tx
          .insert(usersTable)
          .values([
            {
              ...acceptedTerms(),
              email: 'admin@example.test',
              name: 'Admin Test',
              passwordHash,
              role: 'admin',
              emailVerifiedAt: new Date(),
            },
            {
              ...acceptedTerms(),
              email: 'user@example.test',
              name: 'User Test',
              passwordHash,
              emailVerifiedAt: new Date(),
            },
          ])
          .returning({ id: usersTable.id })
        // Two accounts for the user, written as them; the admin holds none
        // (#704).
        await setOwner(tx, user.id)
        await tx.insert(schema.accountsTable).values([
          { name: 'Compte fictif A', type: 'checking' },
          { name: 'Compte fictif B', type: 'savings' },
        ])
        await tx.execute(sql`select set_config('app.user_id', '', true)`)
        // From here on, the app reads and writes as the API does.
        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        await fn({
          tx,
          adminId: admin.id,
          userId: user.id,
          admin: session(admin.id),
          user: session(user.id),
        })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  it('answers 404 to a user on every admin route', async () => {
    await inWorld(async (w) => {
      const routes: ['GET' | 'POST' | 'DELETE', string][] = [
        ['GET', '/api/admin/users'],
        ['GET', '/api/admin/usage'],
        ['POST', `/api/admin/users/${w.adminId}/suspend`],
        ['POST', `/api/admin/users/${w.adminId}/reactivate`],
        ['DELETE', `/api/admin/users/${w.adminId}`],
        ['POST', `/api/admin/users/${w.userId}/tester`],
        ['DELETE', `/api/admin/users/${w.userId}/tester`],
      ]
      for (const [method, url] of routes) {
        const res = await call(method, url, { cookie: w.user })
        expect(res.statusCode, `${method} ${url}`).toBe(404)
      }
    })
  })

  it('lists every account with counts, never data', async () => {
    await inWorld(async (w) => {
      const res = await call('GET', '/api/admin/users', { cookie: w.admin })
      expect(res.statusCode, res.body).toBe(200)
      const users = res.json<Record<string, unknown>[]>()
      expect(users.map((u) => [u.name, u.state, u.accounts, u.you])).toEqual([
        ['Admin Test', 'active', 0, true],
        ['User Test', 'active', 2, false],
      ])
      expect(Object.keys(users[1]).sort()).toEqual(
        [
          'accounts',
          'createdAt',
          'email',
          'id',
          'invitationExpiresAt',
          'invitationId',
          'invitationRemovedAt',
          'invitationShared',
          'lastSignInAt',
          'name',
          'role',
          'state',
          'testerSince',
          'usageRefused',
          'you',
        ].sort(),
      )
      expect(res.body).not.toContain('Compte fictif')
    })
  })

  it('suspends at once: sessions, tokens and sign-in refused, until reactivated', async () => {
    await inWorld(async (w) => {
      const login = () =>
        call('POST', '/api/auth/login', {
          payload: { email: 'user@example.test', password: PASSWORD },
        })
      expect((await login()).statusCode).toBe(200)
      await w.tx.insert(personalAccessTokensTable).values({
        userId: w.userId,
        name: 'Script fictif',
        tokenHash: hashAccessToken(TOKEN),
        tokenPrefix: TOKEN.slice(0, 12),
        scope: 'read',
      })
      expect(
        (await call('GET', '/api/accounts', { bearer: TOKEN })).statusCode,
      ).toBe(200)

      const suspend = await call(
        'POST',
        `/api/admin/users/${w.userId}/suspend`,
        { cookie: w.admin },
      )
      expect(suspend.statusCode, suspend.body).toBe(204)

      // The access JWT still in the browser, the token, a new sign-in.
      expect(
        (await call('GET', '/api/accounts', { cookie: w.user })).statusCode,
      ).toBe(401)
      expect(
        (await call('GET', '/api/accounts', { bearer: TOKEN })).statusCode,
      ).toBe(401)
      const refused = await login()
      expect(refused.statusCode).toBe(401)
      expect(refused.body).toContain('Account suspended')
      const revoked = await w.tx
        .select({ reason: refreshTokensTable.revokedReason })
        .from(refreshTokensTable)
        .where(eq(refreshTokensTable.userId, w.userId))
      expect(revoked.length).toBeGreaterThan(0)
      expect(revoked.every((r) => r.reason === 'suspended')).toBe(true)

      const list = await call('GET', '/api/admin/users', { cookie: w.admin })
      expect(
        list
          .json<{ id: string; state: string }[]>()
          .find((u) => u.id === w.userId)?.state,
      ).toBe('suspended')

      expect(
        (
          await call('POST', `/api/admin/users/${w.userId}/reactivate`, {
            cookie: w.admin,
          })
        ).statusCode,
      ).toBe(204)
      expect((await login()).statusCode).toBe(200)
      // The token stays revoked.
      expect(
        (await call('GET', '/api/accounts', { bearer: TOKEN })).statusCode,
      ).toBe(401)
    })
  })

  it('never acts on the admin themself or on another admin', async () => {
    await inWorld(async (w) => {
      for (const action of ['suspend', 'reactivate']) {
        const res = await call(
          'POST',
          `/api/admin/users/${w.adminId}/${action}`,
          { cookie: w.admin },
        )
        expect(res.statusCode).toBe(409)
      }
      const res = await call('DELETE', `/api/admin/users/${w.adminId}`, {
        cookie: w.admin,
      })
      expect(res.statusCode).toBe(409)
    })
  })

  it('chooses who is a tester, and forgets what was counted of one taken off', async () => {
    await inWorld(async (w) => {
      const tester = async (method: 'POST' | 'DELETE', id = w.userId) =>
        (
          await call(method, `/api/admin/users/${id}/tester`, {
            cookie: w.admin,
          })
        ).statusCode
      const listed = async () =>
        (await call('GET', '/api/admin/users', { cookie: w.admin }))
          .json<{ id: string; testerSince: string | null }[]>()
          .find((u) => u.id === w.userId)?.testerSince

      expect(await listed()).toBeNull()
      expect(await tester('POST')).toBe(204)
      const since = await listed()
      expect(since).toEqual(expect.any(String))
      // Again: the first date stays.
      expect(await tester('POST')).toBe(204)
      expect(await listed()).toBe(since)

      await w.tx.insert(schema.usageDaysTable).values({
        userId: w.userId,
        day: '2026-12-29',
        platform: 'app',
        seconds: 60,
      })
      expect(await tester('DELETE')).toBe(204)
      expect(await tester('DELETE')).toBe(204)
      expect(await listed()).toBeNull()
      expect(await w.tx.select().from(schema.usageDaysTable)).toEqual([])

      // Never the admin; one line in the journal per change.
      expect(await tester('POST', w.adminId)).toBe(409)
      const lines = await w.tx
        .select({ action: adminAuditTable.action })
        .from(adminAuditTable)
      expect(lines.map((line) => line.action).sort()).toEqual([
        'add_tester',
        'remove_tester',
      ])
    })
  })

  it('deletes a user and all their data, with a fresh session only', async () => {
    await inWorld(async (w) => {
      const stale = await call('DELETE', `/api/admin/users/${w.userId}`, {
        cookie: session(w.adminId, false),
      })
      expect(stale.statusCode).toBe(403)

      const res = await call('DELETE', `/api/admin/users/${w.userId}`, {
        cookie: w.admin,
      })
      expect(res.statusCode, res.body).toBe(204)
      const left = await w.tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, w.userId))
      expect(left).toEqual([])

      // The access JWT still in their browser is refused at once (#734).
      const read = await call('GET', '/api/accounts', { cookie: w.user })
      expect(read.statusCode, read.body).toBe(401)
      const write = await call('POST', '/api/accounts', {
        cookie: w.user,
        payload: { name: 'Compte fictif D', type: 'checking' },
      })
      expect(write.statusCode, write.body).toBe(401)
    })
  })

  it('writes each action to the journal, ids only', async () => {
    await inWorld(async (w) => {
      await call('POST', `/api/admin/users/${w.userId}/suspend`, {
        cookie: w.admin,
      })
      await call('POST', `/api/admin/users/${w.userId}/reactivate`, {
        cookie: w.admin,
      })
      await call('DELETE', `/api/admin/users/${w.userId}`, { cookie: w.admin })
      // One transaction: the lines share their time, so compared as a set.
      const lines = await w.tx.select().from(adminAuditTable)
      expect(lines).toHaveLength(3)
      expect(lines.map((l) => [l.adminId, l.action, l.targetUserId])).toEqual(
        expect.arrayContaining([
          [w.adminId, 'suspend', w.userId],
          [w.adminId, 'reactivate', w.userId],
          [w.adminId, 'delete_user', w.userId],
        ]),
      )
    })
  })
})
