import fastifyCookie from '@fastify/cookie'
import {
  type CanActivate,
  RequestMethod,
  type Type,
  ValidationPipe,
} from '@nestjs/common'
import {
  GUARDS_METADATA,
  METHOD_METADATA,
  PATH_METADATA,
} from '@nestjs/common/constants'
import { ModulesContainer } from '@nestjs/core'
import { JwtService } from '@nestjs/jwt'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type { RouteOptions } from 'fastify'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from './app.module'
import { JOURNAL_ROUTES } from './assistant-journal'
import { AccessTokensService } from './auth/access-tokens/access-tokens.service'
import {
  TOKEN_ACCESS_KEY,
  type TokenAccessLevel,
} from './auth/access-tokens/token-access.decorator'
import { JwtGuard } from './auth/guards/jwt.guard'
import { createFastifyAdapter } from './config/fastify-adapter'
import { DatabaseService } from './database/database.service'
import { setOwner } from './database/owner-scope'
import { ownedTableOf } from './database/request-scope/owned-params'
import { WITHOUT_OWNER_SCOPE } from './database/request-scope/owner-scope.interceptor'
import { registerMultipart } from './imports/upload/multipart'
import * as schema from './database/schema'
import { TERMS_VERSION } from './legal/terms-version'
import { usersTable } from './user/user.schema'

/**
 * Route audit of the whole API (#98): every route requires a session except
 * an explicit public allow-list, and the old unguarded `/api/users` CRUD is
 * gone. Routes are discovered from the controllers' metadata and checked
 * against what Fastify actually registered, so a new controller is audited
 * without touching this file; a new public route has to be added below.
 */

// The app's request logger would print a line per request of the audit.
vi.mock('./config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./config/logger')>()
  return {
    ...actual,
    loggerParams: { pinoHttp: { level: 'silent' } },
  }
})

/**
 * Guards that authenticate the caller. Add new ones (e.g. a bearer guard) here.
 * The remote MCP OAuth routes (#78) are not mounted here (`REMOTE_MCP_ENABLED`
 * is off in specs): `auth/oauth/remote-mcp.module.spec.ts` audits them.
 */
const AUTH_GUARDS: Type<CanActivate>[] = [JwtGuard]

/** The only routes reachable without a session. Keep this list short. */
const PUBLIC_ROUTES = [
  'GET /api/health',
  'GET /api/auth/registration-status',
  'GET /api/auth/proof-of-work',
  // The previews' demo sign-in (#608): 404 outside a preview that asked for it.
  'GET /api/auth/demo-sign-in',
  'POST /api/auth/demo-sign-in',
  'POST /api/auth/register',
  // Invitation sign-up (#546): the code in the body, rate limited.
  'POST /api/auth/invitation',
  'POST /api/auth/invitation/passkey-options',
  'POST /api/auth/invitation/accept',
  'POST /api/auth/login',
  'POST /api/auth/refresh',
  'POST /api/auth/logout',
  'POST /api/auth/forgot-password',
  'POST /api/auth/reset-password',
  'POST /api/auth/verify-email',
  // « Mettre mes chiffres » (#1538): clears the example pass, nothing else.
  'POST /api/example/leave',
  // « Ne plus recevoir » from an email (#580): signed link, stops that kind.
  'POST /api/notifications/unsubscribe',
  // Passkey sign-in (#100): it is how a session starts.
  'POST /api/auth/passkeys/authentication/options',
  'POST /api/auth/passkeys/authentication/verify',
  // The second step after the password (#566): its token in the body.
  'POST /api/auth/second-factor/verify',
  'POST /api/auth/second-factor/email',
  // Sign in with Google (#896): the trip to Google and back, then the
  // password with the step's signed cookie.
  'GET /api/auth/oidc/providers',
  'GET /api/auth/oidc/:provider/start',
  'GET /api/auth/oidc/:provider/callback',
  'POST /api/auth/oidc/password',
].sort()

/**
 * The only routes a personal access token may call with a method other than
 * GET/HEAD (#73), with the level they declare through `@TokenAccess()`. Every
 * other mutating route stays session-only. `read` ones save nothing (previews,
 * suggestions). Never add a DELETE, an account, auth, profile or
 * token-management route here, nor another import route: only the bank import
 * preview and commit are open (#103), see `TOKEN_IMPORT_ROUTES`.
 *
 * The MCP write tools (#77, `apps/mcp/src/tools/*-writes.ts`) use:
 * `POST /api/transactions/manual` (add_transaction), `PATCH /api/transactions/:id`
 * and `POST /api/transactions/bulk-update` (categorize_transactions,
 * mark_one_off, set_transaction_note), `POST /api/categorization-rules`,
 * `/preview` and `/apply` (create_rule), `PUT /api/budgets/:categoryId`
 * (set_budget_targets) and `POST /api/budgets/suggest` (budget_suggestions).
 * The MCP import tools (#103, `apps/mcp/src/tools/import-writes.ts`) use
 * `POST /api/imports/preview` (preview_bank_import, stores a pending import)
 * and `POST /api/imports/:id/commit` (commit_bank_import).
 * The investment tools (#104) use `POST /api/accounts/:id/snapshots/bulk`
 * (add_investment_snapshots) and `POST /api/accounts/:id/holdings`,
 * `PUT /api/accounts/:id/holdings/:holdingId` (sync_crypto_holdings: tokens
 * only change hand-entered lines of manual-source crypto accounts, 403
 * otherwise, `CryptoService.assertTokenMayWrite`). Account creation stays
 * session-only.
 * close_months (#342) uses `POST /api/month-close/:month/close` and
 * update_month_review (#534) `PATCH /api/month-close/:month` (ticks and notes);
 * reopening stays session-only.
 * split_transaction (#357) uses `PUT /api/transactions/:id/splits`; undoing a
 * split stays session-only.
 * The others were opened with the tokens for scripts and later tools.
 */
const TOKEN_MUTATING_ROUTES: Record<string, TokenAccessLevel> = {
  'PATCH /api/categorization-rules/:id': 'write',
  // #534: update_month_review (MCP) ticks steps and writes the notes.
  'PATCH /api/month-close/:month': 'write',
  'PATCH /api/recurring/:id': 'write',
  'PATCH /api/transactions/:id': 'write',
  'PATCH /api/transactions/manual/:id': 'write',
  // merge_expected (MCP): an expected charge merged into its bank row.
  'POST /api/transactions/:id/merge': 'write',
  // #104: sync_crypto_holdings (MCP) adds and replaces hand-entered holdings;
  // only manual lines of manual-source accounts (403 otherwise); DELETE stays
  // session-only.
  'POST /api/accounts/:id/holdings': 'write',
  // #358: set_invested_amount (MCP); removing the base stays session-only.
  'POST /api/accounts/:id/invested-base/preview': 'read',
  // ADR 0006 (#413): sync_security_positions (MCP); hand edits, manual prices
  // and deleting a statement stay session-only.
  'POST /api/accounts/:id/positions/statements/:asOf/preview': 'read',
  'POST /api/accounts/:id/snapshots/bulk': 'write',
  'POST /api/budgets/suggest': 'read',
  // #1017: the phone's capture key (and Claude's write token) sends payments
  // « à confirmer »; the key itself never reads nor confirms the inbox.
  'POST /api/capture': 'capture',
  // #1249: categorize_transactions (MCP) takes a line out of « Paiements notés »;
  // deleting a wrong one stays session-only.
  'POST /api/capture/:id/confirm': 'write',
  // #1018: the « Capi » iPhone shortcut (Siri, Apple Pay) sends its text;
  // its cards are placed from the app only.
  'POST /api/capture/phone': 'capture',
  'POST /api/categorization-rules': 'write',
  'POST /api/categorization-rules/apply': 'write',
  'POST /api/categorization-rules/matches': 'read',
  'POST /api/categorization-rules/preview': 'read',
  'POST /api/categorization-rules/suggest': 'read',
  // #518: create_envelope and add_to_envelope (MCP), #537: attaching an
  // expense or a transfer out (add_to_envelope with `transaction`);
  // changing, deleting, taking money out, detaching, splits and keys stay
  // session-only.
  'POST /api/envelopes': 'write',
  'POST /api/envelopes/:id/top-up': 'write',
  'POST /api/envelopes/:id/transactions': 'write',
  'PUT /api/envelopes/:id/estimate': 'write',
  // #1057: Claude reports its Skill version on its own access row only.
  'PUT /api/assistant/skill-version': 'read',
  // #794: file_document (MCP) files a PDF sealed to the public key; the
  // vault's lock, list, file, rename and delete stay session-only.
  'POST /api/documents': 'write',
  // #791 (MCP #794): preview then add a payslip; changing, linking
  // afterwards and deleting stay session-only.
  'POST /api/payslips': 'write',
  'POST /api/payslips/preview': 'read',
  // MCP bank import tools (#103): the preview → commit flow, nothing else.
  // #1025: paid_for_me « Chaque mois » (MCP); stopping stays session-only.
  'POST /api/contact-charges': 'write',
  'POST /api/imports/:id/commit': 'write',
  'POST /api/imports/preview': 'write',
  // #1155: note_fuel_trip (MCP): « J’ai pris l’autre voiture », « + trajet »
  // and « Sans voiture »; removing them and the share's settings stay
  // session-only.
  'POST /api/fuel/shares/:id/away': 'write',
  'POST /api/fuel/shares/:id/extras': 'write',
  'POST /api/fuel/shares/:id/trips': 'write',
  // #342: close_months (MCP); reopen stays session-only.
  'POST /api/month-close/:month/close': 'write',
  // #359: share_expense and link_repayment (MCP), and « Quelqu’un a payé pour moi »;
  // #597: forgive_debt lets a debt go (re-approved by the owner each time);
  // claiming it again, deleting and contact settings stay session-only.
  'POST /api/receivables': 'write',
  'POST /api/receivables/:id/forgive': 'write',
  'POST /api/receivables/debts': 'write',
  'POST /api/receivables/payments': 'write',
  'POST /api/recurring/:id/plan': 'write',
  'POST /api/recurring/confirm': 'write',
  'POST /api/recurring/detect': 'write',
  'POST /api/transactions/bulk-update': 'write',
  'POST /api/transactions/manual': 'write',
  'PUT /api/accounts/:id/holdings/:holdingId': 'write',
  'PUT /api/accounts/:id/invested-base': 'write',
  'PUT /api/accounts/:id/positions/statements/:asOf': 'write',
  'PUT /api/accounts/:id/snapshots/:date': 'write',
  'PUT /api/budgets/:categoryId': 'write',
  // #930: review_subscriptions (MCP) shares a subscription and changes its
  // plan (live items only, 403 on a cancelled or prepaid one); adding one by
  // hand, following a charge and stopping a share stay session-only.
  'PUT /api/recurring/:id/share': 'write',
  'PUT /api/savings/target': 'write',
  // #357: split_transaction (MCP); DELETE (undoing the split) stays
  // session-only.
  'PUT /api/transactions/:id/splits': 'write',
}

/** The only import routes a token may call besides GETs (#103). */
const TOKEN_IMPORT_ROUTES = [
  'POST /api/imports/:id/commit',
  'POST /api/imports/preview',
]

const SOME_UUID = '7f0c5a7e-2d1b-4c3a-9e8f-123456789abc'

type Db = PostgresJsDatabase<typeof schema>

interface DiscoveredRoute {
  key: string
  method: string
  path: string
  guarded: boolean
  /** What a personal access token needs to call it (see `JwtGuard`). */
  tokenAccess: TokenAccessLevel
  /** Runs as its user (`OwnerScopeInterceptor`), not an identity route. */
  ownerScoped: boolean
}

function joinPath(...parts: string[]): string {
  const path = parts
    .flatMap((part) => part.split('/'))
    .filter(Boolean)
    .join('/')
  return `/${path}`
}

function asArray(value: string | string[] | undefined): string[] {
  if (value === undefined) return ['']
  return Array.isArray(value) ? value : [value]
}

function declaredTokenAccess(target: object): TokenAccessLevel | undefined {
  return Reflect.getMetadata(TOKEN_ACCESS_KEY, target) as
    | TokenAccessLevel
    | undefined
}

function hasAuthGuard(target: object): boolean {
  const guards =
    (Reflect.getMetadata(GUARDS_METADATA, target) as unknown[] | undefined) ??
    []
  return guards.some((guard) =>
    AUTH_GUARDS.includes(guard as Type<CanActivate>),
  )
}

/** Every route declared by a controller, with whether an auth guard covers it. */
function discoverRoutes(app: NestFastifyApplication): DiscoveredRoute[] {
  const routes: DiscoveredRoute[] = []
  for (const module of app.get(ModulesContainer).values()) {
    for (const wrapper of module.controllers.values()) {
      const controller = wrapper.metatype as Type | null
      if (!controller) continue
      const classGuarded = hasAuthGuard(controller)
      const classTokenAccess = declaredTokenAccess(controller)
      const classUnscoped = Reflect.getMetadata(WITHOUT_OWNER_SCOPE, controller)
      const prefixes = asArray(
        Reflect.getMetadata(PATH_METADATA, controller) as string | string[],
      )
      const proto = controller.prototype as Record<string, unknown>
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = proto[name]
        if (name === 'constructor' || typeof handler !== 'function') continue
        const requestMethod = Reflect.getMetadata(METHOD_METADATA, handler) as
          | RequestMethod
          | undefined
        if (requestMethod === undefined) continue
        const method = RequestMethod[requestMethod]
        // Same resolution as `JwtGuard`: handler, then class, then the method default.
        const tokenAccess =
          declaredTokenAccess(handler) ??
          classTokenAccess ??
          (method === 'GET' || method === 'HEAD' ? 'read' : 'none')
        const paths = asArray(
          Reflect.getMetadata(PATH_METADATA, handler) as string | string[],
        )
        for (const prefix of prefixes) {
          for (const path of paths) {
            const full = joinPath('api', prefix, path)
            routes.push({
              key: `${method} ${full}`,
              method,
              path: full,
              guarded: classGuarded || hasAuthGuard(handler),
              tokenAccess,
              ownerScoped: !(
                classUnscoped ||
                Reflect.getMetadata(WITHOUT_OWNER_SCOPE, handler)
              ),
            })
          }
        }
      }
    }
  }
  return routes.sort((a, b) => a.key.localeCompare(b.key))
}

describe('API route audit', () => {
  let app: NestFastifyApplication
  let routes: DiscoveredRoute[]
  const registered: string[] = []
  /** The transaction the app's DatabaseService points at, when one is open. */
  let currentTx: Db | undefined

  beforeAll(async () => {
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
    // What the router really serves, to check the metadata discovery is complete.
    app
      .getHttpAdapter()
      .getInstance()
      .addHook('onRoute', (route: RouteOptions) => {
        for (const method of [route.method].flat()) {
          if (method !== 'HEAD') registered.push(`${method} ${route.url}`)
        }
      })
    await app.register(fastifyCookie)
    await registerMultipart(app)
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
    routes = discoverRoutes(app)
  })

  afterAll(async () => {
    await app?.close()
  })

  let ipCounter = 0
  /** A fresh client address per request, so the global rate limit never kicks in. */
  function nextIp() {
    ipCounter += 1
    return `198.51.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
  }

  function send(method: string, url: string, cookie?: string) {
    return app.inject({
      method: method as 'GET',
      url,
      remoteAddress: nextIp(),
      headers: cookie ? { cookie } : {},
    })
  }

  it('discovers every route Fastify registered', () => {
    expect(routes.length).toBeGreaterThan(PUBLIC_ROUTES.length)
    expect(routes.map((route) => route.key)).toEqual(
      [...new Set(registered)].sort(),
    )
  })

  it('guards every route except the public allow-list', () => {
    const unguarded = routes
      .filter((route) => !route.guarded)
      .map((route) => route.key)
    expect(unguarded).toEqual(PUBLIC_ROUTES)
  })

  it('answers 401 without a session on every guarded route', async () => {
    const guarded = routes.filter((route) => route.guarded)
    const statuses: Record<string, number> = {}
    for (const route of guarded) {
      const url = route.path.replace(/:\w+/g, SOME_UUID)
      const res = await send(route.method, url)
      statuses[route.key] = res.statusCode
    }
    expect(statuses).toEqual(
      Object.fromEntries(guarded.map((route) => [route.key, 401])),
    )
  })

  describe('personal access tokens', () => {
    const mutating = () =>
      routes.filter(
        (route) =>
          route.guarded && route.method !== 'GET' && route.method !== 'HEAD',
      )

    it('reach only the allow-listed mutating routes', () => {
      const reachable = Object.fromEntries(
        mutating()
          .filter((route) => route.tokenAccess !== 'none')
          .map((route) => [route.key, route.tokenAccess]),
      )
      expect(reachable).toEqual(TOKEN_MUTATING_ROUTES)
    })

    it('never reach a DELETE route', () => {
      const deletes = routes.filter((route) => route.method === 'DELETE')
      expect(deletes.length).toBeGreaterThan(0)
      for (const route of deletes) {
        expect(route.tokenAccess, route.key).toBe('none')
      }
    })

    it.each([
      '/api/access-tokens',
      '/api/profile',
      '/api/auth',
      '/api/crypto-imports',
    ])('never reach a mutating route under %s', (prefix) => {
      const scoped = mutating().filter((route) => route.path.startsWith(prefix))
      expect(scoped.length).toBeGreaterThan(0)
      for (const route of scoped) {
        expect(route.tokenAccess, route.key).toBe('none')
      }
    })

    it('leave a journal entry on every write route they reach (#1058)', () => {
      const writes = Object.entries(TOKEN_MUTATING_ROUTES)
        .filter(([, level]) => level === 'write')
        .map(([key]) => key)
        .sort()
      // Describe the new route's entry in `assistant-journal/journal-routes.ts`.
      expect(Object.keys(JOURNAL_ROUTES).sort()).toEqual(writes)
    })

    it('reach only the bank import preview and commit under /api/imports', () => {
      const scoped = mutating().filter((route) =>
        route.path.startsWith('/api/imports'),
      )
      const open = scoped
        .filter((route) => route.tokenAccess !== 'none')
        .map((route) => route.key)
        .sort()
      expect(open).toEqual(TOKEN_IMPORT_ROUTES)
      expect(scoped.length).toBeGreaterThan(open.length)
    })

    it.each(['/api/access-tokens', '/api/auth/sessions', '/api/auth/keys'])(
      'never reach %s, even with GET',
      (prefix) => {
        const management = routes.filter((route) =>
          route.path.startsWith(prefix),
        )
        expect(management.length).toBeGreaterThan(0)
        for (const route of management) {
          expect(route.tokenAccess, route.key).toBe('none')
        }
      },
    )
  })

  it('knows the table of every row id in a path (#558)', () => {
    const unknown = routes
      .filter((route) => route.guarded && route.ownerScoped)
      .flatMap((route) =>
        [...route.path.matchAll(/:(\w+)/g)]
          .filter(([, param]) => ownedTableOf(route.path, param) === undefined)
          .map(([, param]) => `${route.key} :${param}`),
      )
    // Name it in `database/request-scope/owned-params.ts`.
    expect(unknown).toEqual([])
  })

  it('no longer routes the old /api/users CRUD', async () => {
    const calls = [
      ['GET', '/api/users'],
      ['POST', '/api/users'],
      ['GET', `/api/users/${SOME_UUID}`],
      ['PATCH', `/api/users/${SOME_UUID}`],
      ['DELETE', `/api/users/${SOME_UUID}`],
    ] as const
    for (const [method, url] of calls) {
      const res = await send(method, url)
      expect(res.statusCode, `${method} ${url}`).toBe(404)
    }
    expect(routes.some((route) => route.path.startsWith('/api/users'))).toBe(
      false,
    )
  })

  describe.skipIf(!process.env.DATABASE_URL)('with a signed-in owner', () => {
    const ROLLBACK = Symbol('rollback')
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    /** Runs `fn` with a synthetic owner inside a transaction that is rolled back. */
    async function asOwner(
      fn: (owner: { id: string; cookie: string; tx: Db }) => Promise<void>,
      termsVersion: string = TERMS_VERSION,
    ) {
      await db
        .transaction(async (tx) => {
          currentTx = tx
          const [owner] = await tx
            .insert(usersTable)
            .values({
              termsAcceptedAt: new Date('2026-12-01'),
              termsVersion,
              email: 'owner@example.test',
              name: 'Owner Test',
              passwordHash: 'synthetic-password-hash',
              emailVerifiedAt: new Date(),
            })
            .returning({ id: usersTable.id })
          // What the request scope does in the app (the double of `db` here
          // has none): the owner's rows are theirs.
          await setOwner(tx, owner.id)
          // A sign-in just now: deleting the account needs a fresh session.
          const token = app
            .get(JwtService, { strict: false })
            .sign({ sub: owner.id, auth_time: Math.floor(Date.now() / 1000) })
          await fn({ id: owner.id, cookie: `token=${token}`, tx })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    }

    it('never serializes the password hash from GET /api/auth/me', async () => {
      await asOwner(async ({ id, cookie }) => {
        const res = await send('GET', '/api/auth/me', cookie)
        expect(res.statusCode).toBe(200)
        expect(res.json()).toMatchObject({ id, name: 'Owner Test' })
        expect(res.json()).not.toHaveProperty('passwordHash')
        expect(res.body).not.toContain('synthetic-password-hash')
      })
    })

    it('updates only the name and theme of the signed-in owner', async () => {
      await asOwner(async ({ id, cookie }) => {
        const res = await app.inject({
          method: 'PATCH',
          url: '/api/profile',
          remoteAddress: nextIp(),
          headers: { cookie },
          payload: { name: 'Renamed Owner', theme: 'dark' },
        })
        expect(res.statusCode).toBe(200)
        expect(res.json()).toMatchObject({
          id,
          name: 'Renamed Owner',
          theme: 'dark',
        })
        expect(res.body).not.toContain('synthetic-password-hash')
      })
    })

    it("dates the testers' notice once, on the session only (#670)", async () => {
      await asOwner(async ({ id, cookie }) => {
        const me = await send('GET', '/api/auth/me', cookie)
        expect(me.json()).toMatchObject({ id, privacyNoticeSeenAt: null })
        const read = () =>
          app.inject({
            method: 'POST',
            url: '/api/profile/privacy-notice',
            remoteAddress: nextIp(),
            headers: { cookie },
          })
        const first = await read()
        expect(first.statusCode).toBe(200)
        const seenAt = (first.json() as { privacyNoticeSeenAt: string })
          .privacyNoticeSeenAt
        expect(seenAt).toEqual(expect.any(String))
        const again = await read()
        expect(again.statusCode).toBe(200)
        expect(again.json()).toMatchObject({ privacyNoticeSeenAt: seenAt })
        const after = await send('GET', '/api/auth/me', cookie)
        expect(after.json()).toMatchObject({ privacyNoticeSeenAt: seenAt })
      })
    })

    it('shows changed terms once, until they are accepted (#761)', async () => {
      await asOwner(async ({ cookie }) => {
        const me = await send('GET', '/api/auth/me', cookie)
        expect(me.json()).toMatchObject({ termsToAccept: true })
        expect(me.json()).not.toHaveProperty('termsVersion')
        const accept = () =>
          app.inject({
            method: 'POST',
            url: '/api/profile/terms',
            remoteAddress: nextIp(),
            headers: { cookie },
          })
        const first = await accept()
        expect(first.statusCode).toBe(200)
        expect(first.json()).toMatchObject({ termsToAccept: false })
        const [{ acceptedAt }] = await currentTx!
          .select({ acceptedAt: usersTable.termsAcceptedAt })
          .from(usersTable)
          .where(eq(usersTable.email, 'owner@example.test'))
        // Again: nothing moves (the database refuses a new date).
        expect((await accept()).statusCode).toBe(200)
        const [after] = await currentTx!
          .select({
            acceptedAt: usersTable.termsAcceptedAt,
            version: usersTable.termsVersion,
          })
          .from(usersTable)
          .where(eq(usersTable.email, 'owner@example.test'))
        expect(after).toEqual({ acceptedAt, version: TERMS_VERSION })
      }, '2026-12-04')
    })

    it('does not ask for terms already accepted (#761)', async () => {
      await asOwner(async ({ cookie }) => {
        const me = await send('GET', '/api/auth/me', cookie)
        expect(me.json()).toMatchObject({ termsToAccept: false })
      })
    })

    it.each([
      { email: 'attacker@example.test' },
      { passwordHash: 'attacker-hash' },
      { id: SOME_UUID },
      { theme: 'neon' },
      { name: '' },
    ])('rejects a profile update with %o', async (payload) => {
      await asOwner(async ({ cookie }) => {
        const res = await app.inject({
          method: 'PATCH',
          url: '/api/profile',
          remoteAddress: nextIp(),
          headers: { cookie },
          payload,
        })
        expect(res.statusCode).toBe(400)
      })
    })

    it('refuses profile and token management to a write token', async () => {
      await asOwner(async ({ id }) => {
        const { token } = await app
          .get(AccessTokensService, { strict: false })
          .create(id, { name: 'Audit token', scope: 'write' })
        const bearer = { authorization: `Bearer ${token}` }
        const calls = [
          ['GET', '/api/auth/me', 200],
          ['PATCH', '/api/profile', 403],
          ['DELETE', '/api/profile', 403],
          ['POST', '/api/profile/privacy-notice', 403],
          ['POST', '/api/profile/terms', 403],
          ['GET', '/api/access-tokens', 403],
          ['POST', '/api/access-tokens', 403],
          ['DELETE', `/api/access-tokens/${SOME_UUID}`, 403],
        ] as const
        for (const [method, url, status] of calls) {
          const res = await app.inject({
            method,
            url,
            remoteAddress: nextIp(),
            headers: bearer,
            payload: method === 'GET' || method === 'DELETE' ? undefined : {},
          })
          expect(res.statusCode, `${method} ${url}`).toBe(status)
        }
      })
    })

    it('opens only the bank import preview and commit to a write token (#103)', async () => {
      await asOwner(async ({ id }) => {
        const tokens = app.get(AccessTokensService, { strict: false })
        const read = await tokens.create(id, { name: 'Read', scope: 'read' })
        const write = await tokens.create(id, { name: 'Write', scope: 'write' })
        const calls = [
          [read.token, 'GET', '/api/imports', 200],
          [read.token, 'POST', '/api/imports/preview', 403],
          [read.token, 'POST', `/api/imports/${SOME_UUID}/commit`, 403],
          // Past the guard: not a multipart body, unknown import.
          [write.token, 'POST', '/api/imports/preview', 415],
          [write.token, 'POST', `/api/imports/${SOME_UUID}/commit`, 404],
          [write.token, 'DELETE', `/api/imports/${SOME_UUID}`, 403],
        ] as const
        for (const [token, method, url, status] of calls) {
          const res = await app.inject({
            method,
            url,
            remoteAddress: nextIp(),
            headers: { authorization: `Bearer ${token}` },
            payload: method === 'POST' ? {} : undefined,
          })
          expect(res.statusCode, `${method} ${url}`).toBe(status)
        }
      })
    })

    it('lets a write token tick, write notes and close a past month, never reopen it (#342, #534)', async () => {
      await asOwner(async ({ id }) => {
        const tokens = app.get(AccessTokensService, { strict: false })
        const read = await tokens.create(id, { name: 'Read', scope: 'read' })
        const write = await tokens.create(id, { name: 'Write', scope: 'write' })
        const calls = [
          [read.token, 'GET', '/api/month-close', 200],
          [read.token, 'GET', '/api/month-close/2020-01', 200],
          [read.token, 'PATCH', '/api/month-close/2020-01', 403],
          [write.token, 'PATCH', '/api/month-close/2020-01', 200],
          [read.token, 'POST', '/api/month-close/2020-01/close', 403],
          [write.token, 'POST', '/api/month-close/2020-01/close', 200],
          [write.token, 'POST', '/api/month-close/2020-01/close', 409],
          // Closed: ticks and notes wait for a reopen, done in the app only.
          [write.token, 'PATCH', '/api/month-close/2020-01', 409],
          [write.token, 'POST', '/api/month-close/2020-01/reopen', 403],
          [read.token, 'POST', '/api/month-close/2020-01/reopen', 403],
          // Not over yet: the current month and later ones are refused.
          [write.token, 'POST', '/api/month-close/2999-01/close', 400],
        ] as const
        for (const [token, method, url, status] of calls) {
          const res = await app.inject({
            method,
            url,
            remoteAddress: nextIp(),
            headers: { authorization: `Bearer ${token}` },
            payload:
              method === 'GET'
                ? undefined
                : method === 'PATCH'
                  ? { acknowledged: ['recurring'], notes: 'Note fictive' }
                  : {},
          })
          expect(res.statusCode, `${method} ${url}`).toBe(status)
        }
        const list = await app.inject({
          method: 'GET',
          url: '/api/month-close',
          remoteAddress: nextIp(),
          headers: { authorization: `Bearer ${read.token}` },
        })
        expect(
          (list.json() as { closed: { month: string }[] }).closed.map(
            (row) => row.month,
          ),
        ).toEqual(['2020-01'])
      })
    })

    it('deletes a finance account only with a fresh session, never with a token (#297)', async () => {
      await asOwner(async ({ id, cookie, tx }) => {
        const [account] = await tx
          .insert(schema.accountsTable)
          .values({ name: 'Compte test', type: 'checking', position: 9_999 })
          .returning({ id: schema.accountsTable.id })
        const url = `/api/accounts/${account.id}`
        const tokens = app.get(AccessTokensService, { strict: false })
        const write = await tokens.create(id, { name: 'Write', scope: 'write' })
        for (const [method, path] of [
          ['DELETE', url],
          ['GET', `${url}/deletion-preview`],
        ] as const) {
          const res = await app.inject({
            method,
            url: path,
            remoteAddress: nextIp(),
            headers: { authorization: `Bearer ${write.token}` },
          })
          expect(res.statusCode, `${method} ${path}`).toBe(403)
        }

        // Signed in an hour ago: the session is no longer fresh.
        const stale = app.get(JwtService, { strict: false }).sign({
          sub: id,
          auth_time: Math.floor(Date.now() / 1000) - 3_600,
        })
        const refused = await send('DELETE', url, `token=${stale}`)
        expect(refused.statusCode).toBe(403)
        expect(refused.body).toContain('Recent authentication required')
        // The preview only reads: a session that is not fresh may see it.
        const preview = await send(
          'GET',
          `${url}/deletion-preview`,
          `token=${stale}`,
        )
        expect(preview.statusCode).toBe(200)
        expect(preview.json()).toMatchObject({ transactions: 0 })

        expect((await send('DELETE', url, cookie)).statusCode).toBe(204)
        expect((await send('GET', url, cookie)).statusCode).toBe(404)
        expect((await send('DELETE', url, cookie)).statusCode).toBe(404)
      })
    })

    it('hands the data archive to a fresh session only, never to a token (#548)', async () => {
      await asOwner(async ({ id, cookie }) => {
        const tokens = app.get(AccessTokensService, { strict: false })
        const write = await tokens.create(id, { name: 'Write', scope: 'write' })
        for (const url of ['/api/data-export', '/api/data-export/summary']) {
          const res = await app.inject({
            method: 'GET',
            url,
            remoteAddress: nextIp(),
            headers: { authorization: `Bearer ${write.token}` },
          })
          expect(res.statusCode, url).toBe(403)
        }

        const stale = app.get(JwtService, { strict: false }).sign({
          sub: id,
          auth_time: Math.floor(Date.now() / 1000) - 3_600,
        })
        const refused = await send('GET', '/api/data-export', `token=${stale}`)
        expect(refused.statusCode).toBe(403)
        expect(refused.body).toContain('Recent authentication required')
        // The counts only read: a session that is not fresh may see them.
        const summary = await send(
          'GET',
          '/api/data-export/summary',
          `token=${stale}`,
        )
        expect(summary.statusCode).toBe(200)
        expect(summary.json()).toMatchObject({ accounts: 0, transactions: 0 })

        const res = await send('GET', '/api/data-export', cookie)
        expect(res.statusCode).toBe(200)
        expect(res.headers['content-type']).toBe('application/zip')
        expect(res.headers['content-disposition']).toMatch(
          /^attachment; filename="capi-\d{4}-\d{2}-\d{2}\.zip"$/,
        )
        expect(res.rawPayload.subarray(0, 2).toString()).toBe('PK')
      })
    })

    it('deletes the signed-in owner account', async () => {
      await asOwner(async ({ id, cookie, tx }) => {
        const res = await send('DELETE', '/api/profile', cookie)
        expect(res.statusCode).toBe(204)
        const remaining = await tx
          .select({ id: usersTable.id })
          .from(usersTable)
          .where(eq(usersTable.id, id))
        expect(remaining).toEqual([])
      })
    })
  })
})
