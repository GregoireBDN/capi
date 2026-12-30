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
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { hashAccessToken } from '#/auth/access-tokens/access-tokens.service'
import { AUTH_ERRORS } from '#/auth/auth.constants'
import { SITE_HEADER, type Site } from '#/common/http/door'
import { EDGE_HEADER, registerPublicEdgeFilter } from '#/common/http/edge'
import { env } from '#/config/env'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { EmailService } from '#/email/email.service'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * The admin account on the public edge (ADR 0010 §1, #568), through the real
 * Nest + Fastify stack and the test database: Caddy names the edge in
 * `X-Capi-Edge`; from `public` the admin API answers 404, the admin can't
 * sign in (password or refresh) and its session or token is refused, while
 * a regular user is served as before. Then the admin's own site (#1764), which
 * names itself in `X-Capi-Site`: once it has served the admin account, Capi
 * refuses it. Synthetic users only; each test rolls back.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

type Db = PostgresJsDatabase<typeof schema>
type Edge = 'public' | 'tailnet' | undefined

const ROLLBACK = Symbol('rollback')
const PASSWORD = 'un mot de passe assez long'
const TOKEN = `fin_pat_${'b'.repeat(43)}`

interface World {
  tx: Db
  adminId: string
  admin: string
  user: string
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Admin on the public edge (HTTP)',
  () => {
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
      registerPublicEdgeFilter(app.getHttpAdapter().getInstance(), false)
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
      method: 'GET' | 'POST',
      url: string,
      edge: Edge,
      {
        cookie,
        bearer,
        payload,
        site,
      }: {
        cookie?: string
        bearer?: string
        payload?: object
        site?: Site
      } = {},
    ) {
      ipCounter += 1
      const remoteAddress = `198.51.100.${(ipCounter % 250) + 1}`
      return withProofOfWork(app, url, payload).then((body) =>
        app.inject({
          method,
          url,
          remoteAddress,
          headers: {
            ...(edge ? { [EDGE_HEADER]: edge } : {}),
            ...(site ? { [SITE_HEADER]: site } : {}),
            ...(cookie ? { cookie } : {}),
            ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
          },
          payload: body,
        }),
      )
    }

    const session = (sub: string) =>
      `token=${jwt.sign({ sub, auth_time: Math.floor(Date.now() / 1000) })}`

    const login = (email: string, edge: Edge, site?: Site) =>
      call('POST', '/api/auth/login', edge, {
        site,
        payload: { email, password: PASSWORD },
      })

    /** The refresh cookie a sign-in set, as a `Cookie` header. */
    const refreshCookieOf = (res: {
      cookies: { name: string; value: string }[]
    }) =>
      `refresh_token=${res.cookies.filter((c) => c.name === 'refresh_token').at(-1)?.value}`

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
          await tx.execute(sql`select set_config('app.user_id', '', true)`)
          await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
          await fn({
            tx,
            adminId: admin.id,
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

    it('answers 404 on the admin API from the public edge, even to the admin', async () => {
      await inWorld(async (w) => {
        for (const url of ['/api/admin/users', '/api/ADMIN/users?x=1']) {
          const res = await call('GET', url, 'public', { cookie: w.admin })
          expect(res.statusCode, url).toBe(404)
        }
        const suspend = await call(
          'POST',
          `/api/admin/users/${w.adminId}/suspend`,
          'public',
          { cookie: w.admin },
        )
        expect(suspend.statusCode).toBe(404)
        // From the tailnet, or without the header (dev), as before.
        for (const edge of ['tailnet', undefined] as const) {
          const res = await call('GET', '/api/admin/users', edge, {
            cookie: w.admin,
          })
          expect(res.statusCode, String(edge)).toBe(200)
        }
      })
    })

    it('refuses the admin’s session and token on the public edge only', async () => {
      await inWorld(async (w) => {
        const publicMe = await call('GET', '/api/auth/me', 'public', {
          cookie: w.admin,
        })
        expect(publicMe.statusCode).toBe(401)
        expect(publicMe.json<{ message: string[] }>().message).toContain(
          AUTH_ERRORS.ADMIN_TAILNET_ONLY,
        )
        expect(
          (await call('GET', '/api/auth/me', 'tailnet', { cookie: w.admin }))
            .statusCode,
        ).toBe(200)

        await w.tx.insert(personalAccessTokensTable).values({
          userId: w.adminId,
          name: 'Script fictif',
          tokenHash: hashAccessToken(TOKEN),
          tokenPrefix: TOKEN.slice(0, 12),
          scope: 'read',
        })
        expect(
          (await call('GET', '/api/auth/me', 'public', { bearer: TOKEN }))
            .statusCode,
        ).toBe(401)

        // A regular user is served on the public edge.
        expect(
          (await call('GET', '/api/auth/me', 'public', { cookie: w.user }))
            .statusCode,
        ).toBe(200)
      })
    })

    it('opens no session for the admin on the public edge, and renews none', async () => {
      await inWorld(async () => {
        const refused = await login('admin@example.test', 'public')
        expect(refused.statusCode).toBe(401)
        expect(refused.json<{ message: string[] }>().message).toContain(
          AUTH_ERRORS.ADMIN_TAILNET_ONLY,
        )
        expect(refused.headers['set-cookie']).toBeUndefined()

        expect((await login('user@example.test', 'public')).statusCode).toBe(
          200,
        )

        const tailnet = await login('admin@example.test', 'tailnet')
        expect(tailnet.statusCode, tailnet.body).toBe(200)
        const cookies = refreshCookieOf(tailnet)
        const renewPublic = await call('POST', '/api/auth/refresh', 'public', {
          cookie: cookies,
        })
        expect(renewPublic.statusCode).toBe(401)
        // The session itself goes on, on its own host.
        const renewTailnet = await call(
          'POST',
          '/api/auth/refresh',
          'tailnet',
          {
            cookie: cookies,
          },
        )
        expect(renewTailnet.statusCode, renewTailnet.body).toBe(200)
      })
    })

    describe('its own site (#1764)', () => {
      const ADMIN_SITE = 'https://admin.capi.example.test'
      const ADMIN = 'admin@example.test'
      let before: string | undefined

      beforeEach(() => {
        before = env.ADMIN_APP_URL
        env.ADMIN_APP_URL = ADMIN_SITE
      })
      afterEach(() => {
        env.ADMIN_APP_URL = before
      })

      const me = (cookie: string, site?: Site) =>
        call('GET', '/api/auth/me', 'tailnet', { cookie, site })
      const renew = (cookie: string, site?: Site) =>
        call('POST', '/api/auth/refresh', 'tailnet', { cookie, site })
      const openedAt = async (w: World) => {
        const [row] = await w.tx
          .select({ at: usersTable.adminSiteOpenedAt })
          .from(usersTable)
          .where(eq(usersTable.id, w.adminId))
        return row.at
      }

      it('changes nothing on Capi until the admin site has served the account', async () => {
        await inWorld(async (w) => {
          const signedIn = await login(ADMIN, 'tailnet')
          expect(signedIn.statusCode, signedIn.body).toBe(200)
          expect((await me(w.admin)).statusCode).toBe(200)
          expect((await renew(refreshCookieOf(signedIn))).statusCode).toBe(200)
          // A right password there is not enough: the page has to be served.
          expect((await login(ADMIN, 'tailnet', 'admin')).statusCode).toBe(200)
          expect(await openedAt(w)).toBeNull()
          expect((await login(ADMIN, 'tailnet')).statusCode).toBe(200)
        })
      })

      it('refuses the account on Capi once its site has served it, and says where to go', async () => {
        await inWorld(async (w) => {
          const onCapi = refreshCookieOf(await login(ADMIN, 'tailnet'))
          expect((await me(w.admin, 'admin')).statusCode).toBe(200)
          expect(await openedAt(w)).toBeInstanceOf(Date)

          for (const refused of [
            await login(ADMIN, 'tailnet'),
            await me(w.admin),
            await renew(onCapi),
          ]) {
            expect(refused.statusCode).toBe(401)
            expect(refused.json()).toMatchObject({
              message: [AUTH_ERRORS.ADMIN_TAILNET_ONLY],
              link: ADMIN_SITE,
            })
            expect(refused.headers['set-cookie']).toBeUndefined()
          }

          const there = await login(ADMIN, 'tailnet', 'admin')
          expect(there.statusCode, there.body).toBe(200)
          expect((await me(w.admin, 'admin')).statusCode).toBe(200)
          expect(
            (await renew(refreshCookieOf(there), 'admin')).statusCode,
          ).toBe(200)
        })
      })

      it('says nothing of it before the right password, and nothing to the others', async () => {
        await inWorld(async (w) => {
          await me(w.admin, 'admin')
          const wrong = await call('POST', '/api/auth/login', 'tailnet', {
            payload: { email: ADMIN, password: 'un autre mot de passe' },
          })
          expect(wrong.statusCode).toBe(401)
          expect(wrong.json()).toMatchObject({
            message: [AUTH_ERRORS.INVALID_CREDENTIALS],
          })
          expect(wrong.json()).not.toHaveProperty('link')

          expect((await login('user@example.test', 'tailnet')).statusCode).toBe(
            200,
          )
          expect((await me(w.user)).statusCode).toBe(200)
        })
      })

      it('gives Capi back to the account when the server has no admin site', async () => {
        await inWorld(async (w) => {
          await me(w.admin, 'admin')
          expect((await me(w.admin)).statusCode).toBe(401)
          env.ADMIN_APP_URL = undefined
          expect((await me(w.admin)).statusCode).toBe(200)
          expect((await login(ADMIN, 'tailnet')).statusCode).toBe(200)
        })
      })

      it('never opens the public edge, whatever the site says', async () => {
        await inWorld(async (w) => {
          const res = await login(ADMIN, 'public', 'admin')
          expect(res.statusCode).toBe(401)
          expect(res.json()).toMatchObject({ link: ADMIN_SITE })
          expect(await openedAt(w)).toBeNull()
        })
      })

      it('leaves an access token of the account alone on the tailnet', async () => {
        await inWorld(async (w) => {
          await me(w.admin, 'admin')
          await w.tx.insert(personalAccessTokensTable).values({
            userId: w.adminId,
            name: 'Script fictif',
            tokenHash: hashAccessToken(TOKEN),
            tokenPrefix: TOKEN.slice(0, 12),
            scope: 'read',
          })
          const res = await call('GET', '/api/auth/me', 'tailnet', {
            bearer: TOKEN,
          })
          expect(res.statusCode).toBe(200)
        })
      })

      it('is dated on an admin account only (database rule)', async () => {
        await inWorld(async (w) => {
          await expect(
            w.tx.transaction((inner) =>
              inner
                .update(usersTable)
                .set({ adminSiteOpenedAt: new Date() })
                .where(eq(usersTable.email, 'user@example.test')),
            ),
          ).rejects.toMatchObject({
            cause: { constraint_name: 'users_admin_site_admins_only' },
          })
        })
      })
    })
  },
)
