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
import { SecurityEvents } from '#/auth'
import { parisToday } from '#/common/calendar'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import {
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
} from '#/database/schema/usage.schema'
import { mondayOf } from './usage.service'

/**
 * The testers' counters (#1523) through the real Nest + Fastify stack and the
 * test database, the API reading as `capi_app`: a tester is counted, nobody
 * else is, a refusal deletes, and no text gets in. Synthetic users only.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const PASSWORD = 'un mot de passe assez long'
const NOTHING = {
  platform: 'app',
  seconds: 0,
  screens: [],
  gestures: [],
  blockages: [],
}
const REFUSED_STATEMENT = {
  block: 'statement_refused',
  screen: 'statements',
  cause: 'format_unknown',
}

describe('mondayOf', () => {
  it.each([
    ['2026-12-28', '2026-12-28'],
    ['2026-12-29', '2026-12-28'],
    ['2027-01-03', '2026-12-28'],
    ['2027-01-04', '2027-01-04'],
  ])('%s belongs to the week of %s', (day, monday) => {
    expect(mondayOf(day)).toBe(monday)
  })
})

describe.skipIf(!process.env.DATABASE_URL)('Usage (HTTP)', () => {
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
  async function call(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    payload?: object,
    userId?: string,
  ) {
    ipCounter += 1
    return app.inject({
      method,
      url,
      remoteAddress: `198.51.100.${(ipCounter % 250) + 1}`,
      headers: userId
        ? {
            cookie: `token=${jwt.sign({ sub: userId, auth_time: Math.floor(Date.now() / 1000) })}`,
          }
        : {},
      payload: await withProofOfWork(app, url, payload),
    })
  }

  async function inWorld(
    values: Partial<typeof usersTable.$inferInsert>,
    fn: (tx: Db, userId: string) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [user] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'tester@example.test',
            name: 'Personne fictive',
            passwordHash,
            emailVerifiedAt: new Date(),
            ...values,
          })
          .returning({ id: usersTable.id })
        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        await fn(tx, user.id)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  const TESTER = { testerSince: new Date() }
  const everything = async (tx: Db) => ({
    days: await tx.select().from(usageDaysTable),
    blocks: await tx.select().from(usageBlocksTable),
    counts: await tx.select().from(usageCountsTable),
  })
  const EMPTY = { days: [], blocks: [], counts: [] }

  it("adds up a tester's time, pages, gestures and blockages", async () => {
    await inWorld(TESTER, async (tx, userId) => {
      const first = await call(
        'POST',
        '/api/usage',
        {
          platform: 'app',
          seconds: 60,
          screens: ['statements', 'home'],
          gestures: ['statement_added'],
          blockages: [REFUSED_STATEMENT, REFUSED_STATEMENT],
        },
        userId,
      )
      expect(first.statusCode, first.body).toBe(204)
      const second = await call(
        'POST',
        '/api/usage',
        {
          ...NOTHING,
          seconds: 45,
          screens: ['home'],
          blockages: [REFUSED_STATEMENT],
        },
        userId,
      )
      expect(second.statusCode, second.body).toBe(204)

      const day = parisToday()
      const week = mondayOf(day)
      const { days, blocks, counts } = await everything(tx)
      expect(days).toEqual([{ userId, day, platform: 'app', seconds: 105 }])
      expect(blocks).toEqual([{ ...REFUSED_STATEMENT, userId, day, times: 3 }])
      expect(counts).toHaveLength(3)
      expect(counts).toEqual(
        expect.arrayContaining([
          { week, kind: 'screen', name: 'home', platform: 'app', people: 2 },
          {
            week,
            kind: 'screen',
            name: 'statements',
            platform: 'app',
            people: 1,
          },
          {
            week,
            kind: 'gesture',
            name: 'statement_added',
            platform: 'app',
            people: 1,
          },
        ]),
      )
    })
  })

  it('never counts more seconds than a day holds', async () => {
    await inWorld(TESTER, async (tx, userId) => {
      await tx.insert(usageDaysTable).values({
        userId,
        day: parisToday(),
        platform: 'app',
        seconds: 86_390,
      })
      await call('POST', '/api/usage', { ...NOTHING, seconds: 60 }, userId)
      expect((await everything(tx)).days[0].seconds).toBe(86_400)
    })
  })

  it.each([
    ['not a tester', { testerSince: null }],
    [
      'a tester who refused',
      { testerSince: new Date(), usageRefusedAt: new Date() },
    ],
  ])('writes nothing for %s, with the same answer', async (_who, values) => {
    await inWorld(values, async (tx, userId) => {
      const res = await call(
        'POST',
        '/api/usage',
        {
          platform: 'web_phone',
          seconds: 60,
          screens: ['home'],
          gestures: ['budget_set'],
          blockages: [REFUSED_STATEMENT],
        },
        userId,
      )
      expect(res.statusCode, res.body).toBe(204)
      expect(await everything(tx)).toEqual(EMPTY)
    })
  })

  it.each([
    ['a label', { screens: ['CB CAFE DU COIN 4,50'] }],
    ['an unknown platform', { platform: 'Pixel de Camille' }],
    ['a page twice', { screens: ['home', 'home'] }],
    ['too many seconds', { seconds: 121 }],
    ['half a second', { seconds: 0.5 }],
    ['an extra field', { note: 'du texte' }],
    [
      'a blockage with a text',
      { blockages: [{ ...REFUSED_STATEMENT, message: 'du texte' }] },
    ],
    [
      'a cause of another blockage',
      { blockages: [{ ...REFUSED_STATEMENT, cause: 'password_wrong' }] },
    ],
    [
      'too many blockages',
      { blockages: Array.from({ length: 21 }, () => REFUSED_STATEMENT) },
    ],
  ])('refuses %s', async (_what, change) => {
    await inWorld(TESTER, async (tx, userId) => {
      const res = await call(
        'POST',
        '/api/usage',
        { ...NOTHING, ...change },
        userId,
      )
      expect(res.statusCode).toBe(400)
      expect(await everything(tx)).toEqual(EMPTY)
    })
  })

  it('needs a session', async () => {
    await inWorld(TESTER, async () => {
      expect((await call('POST', '/api/usage', NOTHING)).statusCode).toBe(401)
      expect(
        (await call('PUT', '/api/usage/refusal', { refused: true })).statusCode,
      ).toBe(401)
    })
  })

  it('refusing deletes, and one can come back', async () => {
    await inWorld(TESTER, async (tx, userId) => {
      const count = () =>
        call('POST', '/api/usage', { ...NOTHING, seconds: 30 }, userId)
      const me = async () =>
        (await call('GET', '/api/auth/me', undefined, userId)).json<{
          testerSince: string | null
          usageRefusedAt: string | null
        }>()
      const refuse = (refused: boolean) =>
        call('PUT', '/api/usage/refusal', { refused }, userId)
      await count()
      expect((await everything(tx)).days).toHaveLength(1)

      expect((await refuse(true)).statusCode).toBe(204)
      expect(await everything(tx)).toEqual(EMPTY)
      expect((await me()).testerSince).not.toBeNull()
      expect((await me()).usageRefusedAt).not.toBeNull()
      await count()
      expect(await everything(tx)).toEqual(EMPTY)

      expect((await refuse(false)).statusCode).toBe(204)
      expect((await me()).usageRefusedAt).toBeNull()
      await count()
      expect((await everything(tx)).days).toHaveLength(1)
    })
  })

  it('keeps no refusal from someone who is not a tester', async () => {
    await inWorld({ testerSince: null }, async (tx, userId) => {
      const res = await call(
        'PUT',
        '/api/usage/refusal',
        { refused: true },
        userId,
      )
      expect(res.statusCode).toBe(204)
      const [user] = await tx
        .select({ refused: usersTable.usageRefusedAt })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
      expect(user.refused).toBeNull()
    })
  })

  it("counts a tester's wrong password, and no one else's", async () => {
    const wrong = () =>
      call('POST', '/api/auth/login', {
        email: 'tester@example.test',
        password: 'un autre mot de passe',
      })
    const settled = () => app.get(SecurityEvents, { strict: false }).settled()
    await inWorld(TESTER, async (tx, userId) => {
      expect((await wrong()).statusCode).toBe(401)
      await settled()
      const { blocks, days, counts } = await everything(tx)
      expect(blocks).toEqual([
        {
          userId,
          day: parisToday(),
          block: 'sign_in_failed',
          screen: 'sign_in',
          cause: 'password_wrong',
          times: 1,
        },
      ])
      expect([days, counts]).toEqual([[], []])
    })
    await inWorld({ testerSince: null }, async (tx) => {
      expect((await wrong()).statusCode).toBe(401)
      await settled()
      expect(await everything(tx)).toEqual(EMPTY)
    })
  })
})
