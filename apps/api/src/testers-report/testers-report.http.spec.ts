import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import type { TestersReportDto } from './testers-report.dto'

/**
 * The testers' report (#1701) through the real Nest + Fastify stack, the API
 * reading as `capi_app`: closed to everyone until the admin opens it to their
 * own account, and never a first name, an id or a picture. Synthetic people.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
type Ids = Record<'owner' | 'admin' | 'tester', string>

const ROLLBACK = Symbol('rollback')
const REPORT = '/api/testers-report'
const SWITCH = '/api/admin/testers-report'

describe.skipIf(!process.env.DATABASE_URL)("The testers' report (HTTP)", () => {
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
  function call(
    method: 'GET' | 'PUT' | 'POST',
    url: string,
    { as, body, edge }: { as: string; body?: object; edge?: string },
  ) {
    ipCounter += 1
    const token = jwt.sign({
      sub: as,
      auth_time: Math.floor(Date.now() / 1000),
    })
    return app.inject({
      method,
      url,
      remoteAddress: `198.51.100.${(ipCounter % 250) + 1}`,
      headers: {
        cookie: `token=${token}`,
        ...(edge ? { 'x-capi-edge': edge } : {}),
      },
      payload: body,
    })
  }

  async function inWorld(fn: (tx: Db, ids: Ids) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const add = async (
          email: string,
          values: Partial<typeof usersTable.$inferInsert> = {},
        ) => {
          const [user] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email,
              name: 'Personne fictive',
              emailVerifiedAt: new Date(),
              ...values,
            })
            .returning({ id: usersTable.id })
          return user.id
        }
        const ids = {
          owner: await add('proprio@example.test'),
          admin: await add('proprio+admin@example.test', { role: 'admin' }),
          tester: await add('testeur@example.test', {
            name: 'Camille',
            testerSince: new Date(),
          }),
        }
        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        await fn(tx, ids)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
      .finally(() => {
        currentTx = undefined
      })
  }

  const open = async (admin: string, to = true) => {
    const res = await call('PUT', SWITCH, { as: admin, body: { open: to } })
    expect(res.statusCode, res.body).toBe(204)
  }

  it('is closed until the admin opens it, to their own account', async () => {
    await inWorld(async (_tx, { owner, admin, tester }) => {
      const isOpen = await call('GET', SWITCH, { as: admin })
      expect(isOpen.json()).toEqual({ open: false })
      expect((await call('GET', REPORT, { as: owner })).statusCode).toBe(404)

      await open(admin)
      expect((await call('GET', REPORT, { as: owner })).statusCode).toBe(200)
      expect((await call('GET', REPORT, { as: tester })).statusCode).toBe(404)
      expect((await call('GET', REPORT, { as: admin })).statusCode).toBe(404)

      await open(admin, false)
      expect((await call('GET', REPORT, { as: owner })).statusCode).toBe(404)
    })
  })

  it('lets nobody but the admin switch it', async () => {
    await inWorld(async (_tx, { owner }) => {
      const res = await call('PUT', SWITCH, { as: owner, body: { open: true } })
      expect(res.statusCode).toBe(404)
    })
  })

  it('gives the words and the figures, never who', async () => {
    await inWorld(async (_tx, { owner, admin, tester }) => {
      await open(admin)
      const sent = await call('POST', '/api/feedback', {
        as: tester,
        body: {
          kind: 'lost',
          text: 'Où est le budget ?',
          screen: 'budget',
          platform: 'web_phone',
          appVersion: '0.16.0',
          device: 'Android, Chrome',
        },
      })
      expect(sent.statusCode, sent.body).toBe(204)

      // Through the public edge, as claude.ai comes in.
      const res = await call('GET', REPORT, { as: owner, edge: 'public' })
      expect(res.statusCode, res.body).toBe(200)
      const report = res.json<TestersReportDto>()
      expect(report.feedback).toEqual([
        {
          kind: 'Pas clair',
          text: 'Où est le budget ?',
          hasPicture: false,
          page: 'Budget',
          place: 'Site, téléphone',
          device: 'Android, Chrome',
          appVersion: '0.16.0',
          state: 'new',
          sentOn: report.today,
        },
      ])
      expect(report.testers).toBe(1)
      expect(res.body).not.toMatch(/Camille|testeur@|[0-9a-f]{8}-[0-9a-f]{4}/)
    })
  })

  it('lists its tool for that account only', async () => {
    await inWorld(async (_tx, { owner, admin, tester }) => {
      const off = async (as: string) =>
        (await call('GET', '/api/modules', { as })).json<{
          mcpToolsOff: string[]
        }>().mcpToolsOff
      expect(await off(owner)).toContain('testers_report')
      await open(admin)
      expect(await off(owner)).not.toContain('testers_report')
      expect(await off(tester)).toContain('testers_report')
    })
  })

  it('is refused by the database to a second account and to an admin', async () => {
    await inWorld(async (tx, { owner, admin, tester }) => {
      const read = (id: string) =>
        tx.transaction((sp) =>
          sp
            .update(usersTable)
            .set({ readsTestersSince: new Date() })
            .where(eq(usersTable.id, id)),
        )
      await expect(read(admin)).rejects.toMatchObject({
        cause: { constraint_name: 'users_admin_reads_testers_there' },
      })
      await read(owner)
      await expect(read(tester)).rejects.toMatchObject({
        cause: { constraint_name: 'users_one_reads_testers' },
      })
    })
  })
})
