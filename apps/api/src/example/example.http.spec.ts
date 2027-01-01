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
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { signExamplePass } from '#/auth/example-pass'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import { EXAMPLE_USER } from '#/database/demo/demo-constants'
import * as schema from '#/database/schema'
import { accountsTable, transactionsTable } from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { ExampleService } from './example.service'

/**
 * « Voir un exemple » (#1538) through the real Nest + Fastify stack and the
 * test database: the example pass answers reads from the example account,
 * refuses everything else, and is nobody's session. Synthetic users only;
 * each test rolls back.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')

interface World {
  tx: Db
  userId: string
  /** The user's session cookie. */
  user: string
  /** The example account's id, when the world has one. */
  exampleId: string | undefined
}

describe.skipIf(!process.env.DATABASE_URL)('The example account (HTTP)', () => {
  let app: NestFastifyApplication
  let client: postgres.Sql
  let db: Db
  let currentTx: Db | undefined
  let jwt: JwtService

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
      .overrideProvider(EmailService)
      .useValue({ enabled: false, from: null })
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
  function call(method: 'GET' | 'POST', url: string, cookie?: string) {
    ipCounter += 1
    return app.inject({
      method,
      url,
      remoteAddress: `198.51.100.${(ipCounter % 250) + 1}`,
      headers: cookie ? { cookie } : {},
    })
  }

  const pass = (value = signExamplePass()) => `example=${value}`

  async function inWorld(
    fn: (world: World) => Promise<void>,
    { withExample = true }: { withExample?: boolean } = {},
  ) {
    await db
      .transaction(async (tx) => {
        currentTx = tx
        const [user] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'user@example.test',
            name: 'User Test',
            passwordHash: 'x',
            emailVerifiedAt: new Date(),
          })
          .returning({ id: usersTable.id })
        const [example] = withExample
          ? await tx
              .insert(usersTable)
              .values({
                ...acceptedTerms(),
                email: EXAMPLE_USER.email,
                name: EXAMPLE_USER.name,
                role: 'example',
                emailVerifiedAt: new Date(),
              })
              .returning({ id: usersTable.id })
          : []
        await tx.execute(sql`select set_config('app.user_id', '', true)`)
        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        await fn({
          tx,
          userId: user.id,
          user: `token=${jwt.sign({ sub: user.id, auth_time: Math.floor(Date.now() / 1000) })}`,
          exampleId: example?.id,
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

  it('answers a read from the example account while the pass is held', async () => {
    await inWorld(async (w) => {
      const own = await call('GET', '/api/auth/me', w.user)
      expect(own.json()).toMatchObject({ id: w.userId, role: 'user' })

      const looking = await call('GET', '/api/auth/me', `${w.user}; ${pass()}`)
      expect(looking.statusCode).toBe(200)
      expect(looking.json()).toMatchObject({
        id: w.exampleId,
        role: 'example',
        name: EXAMPLE_USER.name,
      })
    })
  })

  it('refuses every write and every session-only route while looking', async () => {
    await inWorld(async (w) => {
      const cookie = `${w.user}; ${pass()}`
      for (const [method, url] of [
        ['POST', '/api/accounts'],
        ['POST', '/api/transactions/manual'],
        ['POST', '/api/transactions/bulk-update'],
        ['POST', '/api/access-tokens'],
        ['POST', '/api/example/enter'],
        // Reads a token never gets either: sessions, tokens, the archive.
        ['GET', '/api/auth/sessions'],
        ['GET', '/api/access-tokens'],
        ['GET', '/api/data-export'],
      ] as const) {
        const res = await call(method, url, cookie)
        expect(res.statusCode, `${method} ${url}`).toBe(403)
        expect([res.json().message].flat(), `${method} ${url}`).toContain(
          AUTH_ERRORS.EXAMPLE_READ_ONLY,
        )
      }
      // Nothing was written under either account.
      const accounts = await w.tx.select().from(accountsTable)
      expect(accounts).toHaveLength(0)
    })
  })

  it('takes neither a forged pass, an expired one nor a session token for a pass', async () => {
    await inWorld(async (w) => {
      const forged = jwt.sign({ example: true })
      const session = jwt.sign({ sub: w.userId })
      for (const value of [forged, session, 'not-a-pass']) {
        const res = await call(
          'GET',
          '/api/auth/me',
          `${w.user}; ${pass(value)}`,
        )
        expect(res.json()).toMatchObject({ id: w.userId })
      }
      // And a pass is nobody's session.
      const alone = await call(
        'GET',
        '/api/auth/me',
        `token=${signExamplePass()}`,
      )
      expect(alone.statusCode).toBe(401)
    })
  })

  it('is the user’s own session again without an example account', async () => {
    await inWorld(
      async (w) => {
        const res = await call('GET', '/api/auth/me', `${w.user}; ${pass()}`)
        expect(res.json()).toMatchObject({ id: w.userId, role: 'user' })
      },
      { withExample: false },
    )
  })

  it('leaves by clearing the pass, signed in or not', async () => {
    await inWorld(async () => {
      const res = await call('POST', '/api/example/leave', pass())
      expect(res.statusCode).toBe(204)
      const cleared = res.cookies.find((c) => c.name === 'example')
      expect(cleared?.value).toBe('')
    })
  })

  it('makes the example again without the kinds of account closed to it', async () => {
    await inWorld(
      async (w) => {
        const service = app.get(ExampleService)
        const example = () =>
          w.tx
            .select({ id: usersTable.id })
            .from(usersTable)
            .where(eq(usersTable.role, 'example'))
        const types = async (owner: string) => {
          await w.tx.execute(
            sql`select set_config('app.user_id', ${owner}, true)`,
          )
          const held = await w.tx.select().from(accountsTable)
          return new Set(held.map(({ type }) => type))
        }
        await service.ensure()
        const [open] = await example()
        expect(await types(open.id)).toContain('brokerage')

        vi.stubEnv('EARLY_MODULES_USER_EMAIL', 'someone@capi.test')
        await service.ensure()
        const [shut] = await example()
        expect(shut.id).not.toBe(open.id)
        const left = await types(shut.id)
        expect(left).toContain('life_insurance')
        for (const type of ['brokerage', 'securities', 'crypto'] as const)
          expect(left).not.toContain(type)
        const labels = await w.tx
          .select({
            label: transactionsTable.rawLabel,
            merchant: transactionsTable.merchant,
          })
          .from(transactionsTable)
        expect(labels.length).toBeGreaterThan(100)
        for (const { label, merchant } of labels)
          expect(`${label} ${merchant}`).not.toMatch(/\bPEA\b|BINANCE/i)
        // Recent and without them: kept.
        await service.ensure()
        expect(await example()).toEqual([{ id: shut.id }])
        vi.unstubAllEnvs()
      },
      { withExample: false },
    )
  }, 120_000)

  it('enters only with a session, and makes the example account once', async () => {
    await inWorld(
      async (w) => {
        expect((await call('POST', '/api/example/enter')).statusCode).toBe(401)

        const res = await call('POST', '/api/example/enter', w.user)
        expect(res.statusCode).toBe(204)
        const set = res.cookies.find((c) => c.name === 'example')
        expect(set?.httpOnly).toBe(true)

        const [example] = await w.tx
          .select()
          .from(usersTable)
          .where(eq(usersTable.role, 'example'))
        expect(example).toMatchObject({
          email: EXAMPLE_USER.email,
          passwordHash: null,
          testerSince: null,
        })
        const looking = await call(
          'GET',
          '/api/auth/me',
          `${w.user}; example=${set!.value}`,
        )
        expect(looking.json()).toMatchObject({ id: example.id })
        // What is the user's own has no page there: files, the assistant.
        const modules = await call(
          'GET',
          '/api/modules',
          `${w.user}; example=${set!.value}`,
        )
        const off = (
          modules.json().modules as { id: string; enabled: boolean }[]
        )
          .filter((module) => !module.enabled)
          .map((module) => module.id)
        expect(off.sort()).toEqual(['assistant', 'documents'])

        // A second visit keeps it; a week later it is made again.
        const service = app.get(ExampleService)
        await service.ensure()
        const kept = await w.tx
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.role, 'example'))
        expect(kept).toEqual([{ id: example.id }])
        await service.ensure(new Date(Date.now() + 8 * 24 * 3600 * 1000))
        const remade = await w.tx
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.role, 'example'))
        expect(remade).toHaveLength(1)
        expect(remade[0].id).not.toBe(example.id)
        // The user's own account holds nothing of it.
        await w.tx.execute(
          sql`select set_config('app.user_id', ${w.userId}, true)`,
        )
        expect(await w.tx.select().from(accountsTable)).toHaveLength(0)
      },
      { withExample: false },
    )
  }, 120_000)
})
