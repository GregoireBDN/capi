import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import { DEMO_FEEDBACK_PICTURE } from '#/database/demo/demo-feedback-picture'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import type { FeedbackDto } from './feedback.dto'

/**
 * What testers send (#1685) through the real Nest + Fastify stack and the
 * test database, the API reading as `capi_app`: a tester sends, the admin
 * reads and settles, nobody else sees anything. Synthetic people and picture.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const WORDS = 'La barre reste grise'
const SENT = {
  kind: 'bug',
  text: WORDS,
  picture: DEMO_FEEDBACK_PICTURE,
  screen: 'budget',
  platform: 'app',
  appVersion: '0.16.0 (42)',
  device: 'iPhone 15',
}
const NOBODY = '00000000-0000-4000-8000-000000000000'

/** The demo picture with a place in its metadata (EXIF, comment). */
function withMetadata(base64: string): string {
  const bytes = Buffer.from(base64, 'base64')
  const segment = (marker: number, words: string) => {
    const text = Buffer.from(words)
    const head = Buffer.from([0xff, marker, 0, 0])
    head.writeUInt16BE(text.length + 2, 2)
    return Buffer.concat([head, text])
  }
  return Buffer.concat([
    bytes.subarray(0, 2),
    segment(0xe1, 'Exif lieu fictif'),
    segment(0xfe, 'appareil fictif'),
    bytes.subarray(2),
  ]).toString('base64')
}

describe.skipIf(!process.env.DATABASE_URL)('Feedback (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let jwt: JwtService

  beforeAll(async () => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
    // Each request is a savepoint of the test's transaction, as its user.
    const database = Object.create(DatabaseService.prototype) as DatabaseService
    Object.defineProperty(database, 'fixed', { get: () => currentTx })
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue(database)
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
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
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
      payload,
    })
  }

  async function inWorld(
    values: Partial<typeof usersTable.$inferInsert>,
    fn: (tx: Db, ids: { tester: string; admin: string }) => Promise<void>,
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
            emailVerifiedAt: new Date(),
            ...values,
          })
          .returning({ id: usersTable.id })
        const [admin] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'admin@example.test',
            name: 'Admin fictif',
            role: 'admin',
            emailVerifiedAt: new Date(),
          })
          .returning({ id: usersTable.id })
        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        await fn(tx, { tester: user.id, admin: admin.id })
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
  const send = (userId: string, change: object = {}) =>
    call('POST', '/api/feedback', { ...SENT, ...change }, userId)
  const list = async (admin: string) => {
    const res = await call('GET', '/api/admin/feedback', undefined, admin)
    expect(res.statusCode, res.body).toBe(200)
    return res.json<FeedbackDto[]>()
  }

  it("keeps a tester's picture and words, for the admin", async () => {
    await inWorld(TESTER, async (_tx, { tester, admin }) => {
      const res = await send(tester)
      expect(res.statusCode, res.body).toBe(204)

      const [sent, ...others] = await list(admin)
      expect(others).toEqual([])
      const { picture, ...about } = SENT
      expect(sent).toEqual({
        ...about,
        id: expect.any(String),
        name: 'Personne fictive',
        hasPicture: true,
        state: 'new',
        sentAt: expect.any(String),
        settledAt: null,
      })
      const shown = await call(
        'GET',
        `/api/admin/feedback/${sent.id}/picture`,
        undefined,
        admin,
      )
      expect(shown.json()).toEqual({
        picture: `data:image/jpeg;base64,${picture}`,
      })
    })
  })

  it('holds neither the words nor the picture in clear', async () => {
    await inWorld(TESTER, async (tx, { tester }) => {
      await send(tester)
      await tx.execute(sql`reset role`)
      const [row] = await tx.execute<{ row: string }>(
        sql`select tester_feedback::text as row from tester_feedback`,
      )
      expect(row.row).not.toContain(WORDS)
      expect(row.row).not.toContain(DEMO_FEEDBACK_PICTURE.slice(0, 40))
      expect(row.row.match(/enc:v1:/g)).toHaveLength(2)
    })
  })

  it("drops the picture's metadata", async () => {
    await inWorld(TESTER, async (_tx, { tester, admin }) => {
      const res = await send(tester, {
        picture: `data:image/jpeg;base64,${withMetadata(DEMO_FEEDBACK_PICTURE)}`,
      })
      expect(res.statusCode, res.body).toBe(204)
      const [{ id }] = await list(admin)
      const url = `/api/admin/feedback/${id}/picture`
      expect((await call('GET', url, undefined, admin)).json()).toEqual({
        picture: `data:image/jpeg;base64,${DEMO_FEEDBACK_PICTURE}`,
      })
    })
  })

  it('takes a text or a picture alone', async () => {
    await inWorld(TESTER, async (_tx, { tester, admin }) => {
      expect((await send(tester, { picture: undefined })).statusCode).toBe(204)
      expect((await send(tester, { text: '   ' })).statusCode).toBe(204)
      const sent = await list(admin)
      expect(sent.map((one) => [one.text, one.hasPicture])).toEqual(
        expect.arrayContaining([
          [WORDS, false],
          [null, true],
        ]),
      )
      const [without] = sent.filter((one) => !one.hasPicture)
      const url = `/api/admin/feedback/${without.id}/picture`
      expect((await call('GET', url, undefined, admin)).statusCode).toBe(404)
    })
  })

  it('takes a question the assistant missed, in words alone (#1715)', async () => {
    await inWorld(TESTER, async (_tx, { tester, admin }) => {
      const res = await send(tester, {
        kind: 'answer',
        text: 'mes courses en ligne',
        picture: undefined,
        screen: undefined,
      })
      expect(res.statusCode, res.body).toBe(204)
      expect(await list(admin)).toMatchObject([
        {
          kind: 'answer',
          text: 'mes courses en ligne',
          hasPicture: false,
          screen: null,
        },
      ])
    })
  })

  it.each([
    ['nothing said', { text: '', picture: undefined }],
    ['a missed question with a picture', { kind: 'answer' }],
    ['a file that is no picture', { picture: 'JVBERi0xLjQK' }],
    ['a picture too large', { picture: 'A'.repeat(546_200) }],
    ['an unknown page', { screen: '/transactions/42' }],
    ['an unknown kind', { kind: 'colère' }],
    ['words too long', { text: 'a'.repeat(1001) }],
    ['a device with a hidden character', { device: 'iPhone\u0000' }],
    ['an extra field', { userId: NOBODY }],
  ])('refuses %s', async (_what, change) => {
    await inWorld(TESTER, async (_tx, { tester, admin }) => {
      const res = await send(tester, change)
      expect(res.statusCode).toBe(400)
      expect(res.body).not.toContain(WORDS)
      expect(await list(admin)).toEqual([])
    })
  })

  it('answers 404 to anyone who is not a tester', async () => {
    await inWorld({ testerSince: null }, async (_tx, { tester, admin }) => {
      expect((await send(tester)).statusCode).toBe(404)
      expect((await send(admin)).statusCode).toBe(404)
      expect((await call('POST', '/api/feedback', SENT)).statusCode).toBe(401)
      expect(await list(admin)).toEqual([])
    })
  })

  it('moves from new to do, settled, and open again', async () => {
    await inWorld(TESTER, async (_tx, { tester, admin }) => {
      await send(tester)
      const [{ id }] = await list(admin)
      const move = async (state: string) => {
        const url = `/api/admin/feedback/${id}/state`
        const res = await call('PUT', url, { state }, admin)
        expect(res.statusCode, res.body).toBe(204)
        const [now] = await list(admin)
        return [now.state, now.settledAt !== null]
      }
      expect(await move('todo')).toEqual(['todo', false])
      expect(await move('done')).toEqual(['done', true])
      expect(await move('done')).toEqual(['done', true])
      expect(await move('new')).toEqual(['new', false])

      const url = `/api/admin/feedback/${id}`
      const gone = () => call('DELETE', url, undefined, admin)
      expect((await gone()).statusCode).toBe(204)
      expect((await gone()).statusCode).toBe(404)
      expect(await list(admin)).toEqual([])
    })
  })

  it('shows the admin routes to an admin only', async () => {
    await inWorld(TESTER, async (tx, { tester, admin }) => {
      await send(tester)
      const [{ id }] = await list(admin)
      const base = '/api/admin/feedback'
      const tries = [
        call('GET', base, undefined, tester),
        call('GET', `${base}/${id}/picture`, undefined, tester),
        call('PUT', `${base}/${id}/state`, { state: 'done' }, tester),
        call('DELETE', `${base}/${id}`, undefined, tester),
      ]
      for (const attempt of tries) expect((await attempt).statusCode).toBe(404)

      // The policies: the sender and an admin, nobody else.
      const [other] = await tx
        .insert(usersTable)
        .values({ ...acceptedTerms(), email: 'autre@example.test', name: 'X' })
        .returning({ id: usersTable.id })
      const seenBy = async (userId: string) => {
        await setOwner(tx, userId)
        return (await tx.select().from(schema.testerFeedbackTable)).length
      }
      expect(await seenBy(tester)).toBe(1)
      expect(await seenBy(admin)).toBe(1)
      expect(await seenBy(other.id)).toBe(0)
    })
  })
})
