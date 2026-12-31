import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { AppModule } from '#/app.module'
import { addDays, parisToday } from '#/common/calendar'
import { env } from '#/config/env'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DEMO_FEEDBACK_PICTURE } from '#/database/demo/demo-feedback-picture'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { announcementsTable, announcementViewsTable } from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import type {
  AdminAnnouncementsDto,
  NextAnnouncementDto,
} from './announcements.dto'

/**
 * The admin's messages (#1850) through the real Nest + Fastify stack and the
 * test database, the API reading as `capi_app`: the admin sends, whom it is
 * for sees it, once or once a day, and nobody else. Synthetic people.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const INSTALL = 'https://testflight.apple.com/join/exemple'
const TODAY = parisToday()
const YESTERDAY = addDays(TODAY, -1)
const DAY_MS = 86_400_000
const TEXT = {
  kind: 'text',
  title: 'Les relevés arrivent seuls',
  body: null,
  page: 'statements',
  image: null,
  audience: 'everyone',
  people: [] as string[],
  repeat: 'once',
  startsOn: TODAY,
  endsOn: addDays(TODAY, 6),
}
const CODE = {
  ...TEXT,
  kind: 'code',
  title: null,
  page: null,
  audience: 'without_code',
}
const APP = { ...CODE, kind: 'app', audience: 'without_app' }

describe.skipIf(!process.env.DATABASE_URL)('Messages (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let jwt: JwtService
  const installBefore = env.TESTFLIGHT_URL

  beforeAll(async () => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
    // Each request is a savepoint of the test's transaction.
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

  beforeEach(() => {
    env.TESTFLIGHT_URL = INSTALL
  })
  afterEach(() => {
    env.TESTFLIGHT_URL = installBefore
  })
  afterAll(async () => {
    await app?.close()
    await client?.end()
  })

  let ipCounter = 0
  async function call(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    userId: string,
    payload?: object,
  ) {
    ipCounter += 1
    return app.inject({
      method,
      url: `/api${url}`,
      remoteAddress: `198.51.100.${(ipCounter % 250) + 1}`,
      headers: {
        cookie: `token=${jwt.sign({ sub: userId, auth_time: Math.floor(Date.now() / 1000) })}`,
      },
      payload,
    })
  }

  type NewUser = Partial<typeof usersTable.$inferInsert>
  let people = 0
  async function person(tx: Db, values: NewUser = {}): Promise<string> {
    people += 1
    const [user] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email: `personne-${people}@example.test`,
        name: `Prénom${people} Fictif`,
        emailVerifiedAt: new Date(),
        ...values,
      })
      .returning({ id: usersTable.id })
    return user.id
  }

  async function inWorld(
    fn: (tx: Db, ids: { admin: string; user: string }) => Promise<void>,
  ) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const admin = await person(tx, { role: 'admin' })
        const user = await person(tx)
        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        await fn(tx, { admin, user })
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  const send = (admin: string, message: object = TEXT) =>
    call('POST', '/admin/announcements', admin, message)
  async function sent(admin: string, message: object = TEXT) {
    const res = await send(admin, message)
    expect(res.statusCode, res.body).toBe(204)
  }
  async function read(admin: string) {
    const res = await call('GET', '/admin/announcements', admin)
    expect(res.statusCode, res.body).toBe(200)
    return res.json<AdminAnnouncementsDto>()
  }
  async function opening(user: string, surface = 'other') {
    const res = await call('POST', '/announcements/next', user, { surface })
    expect(res.statusCode, res.body).toBe(200)
    return res.json<NextAnnouncementDto>().announcement
  }
  const view = async (user: string, id: string, done = false) =>
    (await call('PUT', `/announcements/${id}/view`, user, { done })).statusCode
  /** As if the last showing was the day before. */
  const nextDay = (tx: Db) =>
    tx.update(announcementViewsTable).set({ lastShownOn: YESTERDAY })

  it('shows a message once, whatever the device', async () => {
    await inWorld(async (tx, { admin, user }) => {
      expect(await opening(user)).toBeNull()
      await sent(admin)
      const message = await opening(user)
      expect(message).toEqual({
        id: expect.any(String) as string,
        kind: 'text',
        title: TEXT.title,
        body: null,
        page: 'statements',
        image: null,
        installUrl: null,
      })
      expect(await view(user, message!.id)).toBe(204)
      expect(await opening(user, 'app')).toBeNull()
      await nextDay(tx)
      expect(await opening(user)).toBeNull()
      expect((await read(admin)).announcements[0]).toMatchObject({
        seen: 1,
        people: 1,
      })
    })
  })

  it('shows the picture the admin added, to whom it is for', async () => {
    await inWorld(async (_tx, { admin, user }) => {
      await sent(admin)
      const [{ id: plain, hasImage }] = (await read(admin)).announcements
      expect(hasImage).toBe(false)
      const imageOf = (id: string, who = admin) =>
        call('GET', `/admin/announcements/${id}/image`, who)
      expect((await imageOf(plain)).statusCode).toBe(404)
      await call('DELETE', `/admin/announcements/${plain}`, admin)

      const src = `data:image/jpeg;base64,${DEMO_FEEDBACK_PICTURE}`
      await sent(admin, { ...TEXT, image: src })
      const image = { src, width: 240, height: 420 }
      const { id } = (await opening(user))!
      expect(await opening(user)).toMatchObject({ image })
      const [listed] = (await read(admin)).announcements
      expect(listed).toMatchObject({ id, hasImage: true })
      expect(listed).not.toHaveProperty('image')
      expect((await imageOf(id)).json()).toEqual(image)
      expect((await imageOf(id, user)).statusCode).toBe(404)
    })
  })

  it('shows one again each day, until it is done', async () => {
    await inWorld(async (tx, { admin, user }) => {
      await sent(admin, { ...CODE, repeat: 'daily' })
      const { id } = (await opening(user))!
      expect(await view(user, id, true)).toBe(404)
      await view(user, id)
      expect(await opening(user)).toBeNull()
      await nextDay(tx)
      expect(await opening(user)).toMatchObject({ id })
      expect(await view(user, id, true)).toBe(204)
      expect(await view(user, id, true)).toBe(204)
      await nextDay(tx)
      expect(await opening(user)).toBeNull()
    })
  })

  it('shows one message at an opening, the oldest first', async () => {
    await inWorld(async (tx, { admin, user }) => {
      await sent(admin, CODE)
      await tx
        .update(announcementsTable)
        .set({ createdAt: new Date(Date.now() - DAY_MS) })
      await sent(admin)
      const first = await opening(user)
      expect(first).toMatchObject({ kind: 'code' })
      await view(user, first!.id)
      expect(await opening(user)).toMatchObject({ kind: 'text' })
    })
  })

  it('offers the app where it can be installed, to who never opened it', async () => {
    await inWorld(async (_tx, { admin, user }) => {
      await sent(admin, APP)
      expect(await opening(user, 'other')).toBeNull()
      for (const surface of ['iphone', 'computer'])
        expect(await opening(user, surface)).toMatchObject({
          kind: 'app',
          installUrl: INSTALL,
        })
      // Opening the app once is having it, on every device.
      expect(await opening(user, 'app')).toBeNull()
      expect(await opening(user, 'iphone')).toBeNull()
      const { people: known } = await read(admin)
      expect(known.find((p) => p.id === user)).toMatchObject({ hasApp: true })
      expect((await send(admin, APP)).statusCode).toBe(409)
    })
  })

  it('needs the app to be installable', async () => {
    await inWorld(async (_tx, { admin, user }) => {
      await sent(admin, APP)
      env.TESTFLIGHT_URL = undefined
      expect((await send(admin, APP)).statusCode).toBe(409)
      expect((await read(admin)).installable).toBe(false)
      expect(await opening(user, 'iphone')).toBeNull()
    })
  })

  it('is seen by whom it is for only', async () => {
    await inWorld(async (tx, { admin, user }) => {
      await tx.execute(sql.raw('reset role'))
      const tester = await person(tx, { testerSince: new Date() })
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      await sent(admin, { ...TEXT, audience: 'testers' })
      expect(await opening(user)).toBeNull()
      const { id } = (await opening(tester))!
      // Nor is it marked as seen by someone else.
      expect(await view(user, id)).toBe(404)
      await tx.delete(announcementsTable)

      await sent(admin, { ...TEXT, audience: 'picked', people: [user] })
      expect(await opening(tester)).toBeNull()
      expect(await opening(user)).not.toBeNull()
    })
  })

  it('keeps those who no longer come once they are back', async () => {
    await inWorld(async (tx, { admin, user }) => {
      await tx
        .update(usersTable)
        .set({ createdAt: new Date(Date.now() - 20 * DAY_MS) })
        .where(eq(usersTable.id, user))
      const { people: known } = await read(admin)
      expect(known).toEqual([
        {
          id: user,
          name: expect.stringMatching(/^Prénom\d+$/) as string,
          tester: false,
          hasCode: false,
          hasApp: false,
          away: true,
        },
      ])
      await sent(admin, { ...TEXT, audience: 'away' })
      await tx
        .update(usersTable)
        .set({ lastSignInAt: new Date() })
        .where(eq(usersTable.id, user))
      expect((await read(admin)).people[0].away).toBe(false)
      expect(await opening(user)).not.toBeNull()
    })
  })

  it('waits for its first day, and ends when stopped or deleted', async () => {
    await inWorld(async (tx, { admin, user }) => {
      await sent(admin, { ...TEXT, startsOn: addDays(TODAY, 1) })
      expect(await opening(user)).toBeNull()
      await tx.update(announcementsTable).set({ startsOn: TODAY })
      const { id } = (await opening(user))!
      const path = `/admin/announcements/${id}`
      expect((await call('POST', `${path}/stop`, admin)).statusCode).toBe(204)
      expect(await opening(user)).toBeNull()
      const { stoppedAt } = (await read(admin)).announcements[0]
      expect(stoppedAt).not.toBeNull()
      await call('POST', `${path}/stop`, admin)
      expect((await read(admin)).announcements[0].stoppedAt).toBe(stoppedAt)
      expect((await call('DELETE', path, admin)).statusCode).toBe(204)
      expect((await read(admin)).announcements).toEqual([])
      expect((await call('DELETE', path, admin)).statusCode).toBe(404)
      expect((await call('POST', `${path}/stop`, admin)).statusCode).toBe(404)
    })
  })

  it.each([
    ['a written message without a title', { title: '  ' }],
    ['a ready-made one with words', { kind: 'code' }],
    ['a page out of the list', { page: 'https://example.test' }],
    ['a picture that is no JPEG', { image: 'aVZCT1J3MEs=' }],
    ['a ready-made one with a picture', { ...CODE, image: '/9j/' }],
    ['a first day gone by', { startsOn: YESTERDAY }],
    ['an end before its start', { endsOn: YESTERDAY }],
    ['more than 90 days', { endsOn: addDays(TODAY, 90) }],
    ['a day that does not exist', { endsOn: '2027-02-31' }],
    ['a list of nobody', { audience: 'picked' }],
  ])('refuses %s', async (_what, change) => {
    await inWorld(async (_tx, { admin }) => {
      expect((await send(admin, { ...TEXT, ...change })).statusCode).toBe(400)
    })
  })

  it('names nobody else than a user who can see it', async () => {
    await inWorld(async (_tx, { admin, user }) => {
      for (const message of [
        { ...TEXT, people: [user] },
        { ...TEXT, audience: 'picked', people: [admin] },
      ])
        expect((await send(admin, message)).statusCode).toBe(400)
      const nobody = { ...TEXT, audience: 'testers' }
      expect((await send(admin, nobody)).statusCode).toBe(409)
    })
  })

  it('is closed to a user, and shows an admin nothing', async () => {
    await inWorld(async (_tx, { admin, user }) => {
      expect((await call('GET', '/admin/announcements', user)).statusCode).toBe(
        404,
      )
      expect((await send(user)).statusCode).toBe(404)
      await sent(admin)
      expect(await opening(admin, 'app')).toBeNull()
    })
  })
})
