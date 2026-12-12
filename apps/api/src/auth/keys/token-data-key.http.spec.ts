import fastifyCookie from '@fastify/cookie'
import { ValidationPipe } from '@nestjs/common'
import type { NestFastifyApplication } from '@nestjs/platform-fastify'
import { Test } from '@nestjs/testing'
import * as bcrypt from 'bcryptjs'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import * as crypto from 'node:crypto'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { AppModule } from '#/app.module'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import {
  oauthAuthorizationCodesTable,
  oauthGrantsTable,
  oauthTokensTable,
} from '#/auth/oauth/oauth.schema'
import {
  LOCKED_TEXT,
  setUserTextEncryption,
} from '#/common/encryption/user-text'
import { createFastifyAdapter } from '#/config/fastify-adapter'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { switchEveryModuleOn } from '#/database/request-scope/module-switches'

/**
 * Tokens carry the user's data key (ADR 0011 B4, #748), through the real
 * Nest + Fastify stack and the test database: an access token made by a
 * session that holds the key, and the tokens of an approved remote MCP
 * connection, read and write the labels and notes like the session; a
 * revoked or rotated token keeps no copy; a locked session makes none.
 * Each test runs in a rolled-back transaction.
 */

vi.mock('#/config/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/logger')>()
  return { ...actual, loggerParams: { pinoHttp: { level: 'silent' } } }
})

const ISSUER = 'https://mcp.example.test'
const RESOURCE = `${ISSUER}/mcp`
const CALLBACK = 'https://claude.ai/api/mcp/auth_callback'

vi.mock('#/config/env', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/config/env')>()
  return {
    ...actual,
    env: {
      ...actual.env,
      remoteMcp: {
        enabled: true,
        issuer: 'https://mcp.example.test',
        resource: 'https://mcp.example.test/mcp',
        authorizationEndpoint: 'http://localhost:3000/oauth/authorize',
        redirectUris: ['https://claude.ai/api/mcp/auth_callback'],
      },
    },
  }
})

type Db = PostgresJsDatabase<typeof schema>
const ROLLBACK = Symbol('rollback')
const EMAIL = 'token-owner@example.test'
const PASSWORD = 'correct horse battery staple'
// Synthetic words, searched for in the raw rows afterwards.
const LABEL = 'PAIEMENT CB 0412 TESTVILLE FROMAGERIEZ'
const NOTE = 'comtesecret'

interface TokenPair {
  access_token: string
  refresh_token: string
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Tokens and the data key (HTTP)',
  () => {
    let app: NestFastifyApplication
    let client: postgres.Sql
    let db: Db
    let currentTx: Db | undefined
    let passwordHash: string

    beforeAll(async () => {
      setUserTextEncryption(true)
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
      // A real DatabaseService on the test's transaction, so that the owner
      // scope (and its keys) runs as in the app.
      const database = Object.create(DatabaseService.prototype) as object
      Object.defineProperty(database, 'fixed', {
        get() {
          if (!currentTx) throw new Error('No test transaction is open')
          return currentTx
        },
      })
      Object.assign(database, { ping: () => Promise.resolve() })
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
      passwordHash = await bcrypt.hash(PASSWORD, 4)
    })

    afterAll(async () => {
      setUserTextEncryption(undefined)
      await app?.close()
      await client?.end()
    })

    let ipCounter = 0
    const nextIp = () => {
      ipCounter += 1
      return `198.18.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`
    }

    function call(
      method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
      url: string,
      {
        cookie,
        bearer,
        payload,
      }: { cookie?: string; bearer?: string; payload?: object } = {},
    ) {
      return app.inject({
        method,
        url,
        remoteAddress: nextIp(),
        headers: {
          ...(cookie ? { cookie } : {}),
          ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
        },
        payload,
      })
    }

    async function login(): Promise<Record<string, string>> {
      const res = await call('POST', '/api/auth/login', {
        payload: { email: EMAIL, password: PASSWORD },
      })
      expect(res.statusCode, res.body).toBe(200)
      return Object.fromEntries(
        res.cookies.filter((c) => c.value).map((c) => [c.name, c.value]),
      )
    }

    const cookieOf = (cookies: Record<string, string>, without?: string) =>
      Object.entries(cookies)
        .filter(([name]) => name !== without)
        .map(([name, value]) => `${name}=${value}`)
        .join('; ')

    interface Owner {
      id: string
      tx: Db
      accountId: string
    }

    async function asOwner(fn: (owner: Owner) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          currentTx = tx
          const [owner] = await tx
            .insert(usersTable)
            .values({
              ...acceptedTerms(),
              email: EMAIL,
              name: 'Token Owner',
              passwordHash,
              role: 'user',
              emailVerifiedAt: new Date(),
            })
            .returning({ id: usersTable.id })
          await tx.execute(
            sql`select set_config('app.user_id', ${owner.id}, true)`,
          )
          // Connecting an assistant needs « Assistant IA » on (#1053).
          await switchEveryModuleOn(tx)
          const [account] = await tx
            .insert(schema.accountsTable)
            .values({ name: 'Compte test', type: 'checking' })
            .returning({ id: schema.accountsTable.id })
          await tx.insert(schema.transactionsTable).values({
            accountId: account.id,
            bookingDate: '2026-11-04',
            amountCents: -890,
            rawLabel: LABEL,
            kind: 'expense',
            manual: true,
            dedupeHash: `manual:${crypto.randomUUID()}`,
          })
          await fn({ id: owner.id, tx, accountId: account.id })
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
        .finally(() => {
          currentTx = undefined
        })
    }

    /** Signs in (which makes the data key) and moves the text under it. */
    async function signedIn(): Promise<Record<string, string>> {
      const cookies = await login()
      const list = await call('GET', '/api/transactions', {
        cookie: cookieOf(cookies),
      })
      expect(list.statusCode, list.body).toBe(200)
      return cookies
    }

    async function createToken(
      cookie: string,
      scope: 'read' | 'write' = 'read',
    ) {
      return call('POST', '/api/access-tokens', {
        cookie,
        payload: { name: 'Claude', scope },
      })
    }

    type Item = { id: string; rawLabel: string; note: string | null }
    const firstItem = async (bearer: string): Promise<Item> => {
      const res = await call('GET', '/api/transactions', { bearer })
      expect(res.statusCode, res.body).toBe(200)
      return res.json<{ items: Item[] }>().items[0]
    }

    async function dump(tx: Db): Promise<string> {
      const rows = await tx.execute<{ row: string }>(sql`
      select row_to_json(t)::text as row from transactions t`)
      return rows.map((r) => r.row).join('\n')
    }

    const pkce = () => {
      const verifier = crypto.randomBytes(32).toString('base64url')
      const challenge = crypto
        .createHash('sha256')
        .update(verifier)
        .digest('base64url')
      return { verifier, challenge }
    }

    async function connect(cookie: string) {
      const registered = await call('POST', '/api/oauth/register', {
        payload: { client_name: 'Claude', redirect_uris: [CALLBACK] },
      })
      expect(registered.statusCode, registered.body).toBe(201)
      const clientId = registered.json<{ client_id: string }>().client_id
      const { verifier, challenge } = pkce()
      const approved = await call('POST', '/api/oauth/authorize', {
        cookie,
        payload: {
          client_id: clientId,
          redirect_uri: CALLBACK,
          response_type: 'code',
          code_challenge: challenge,
          code_challenge_method: 'S256',
          scope: 'read write',
          state: 'state-1',
          resource: RESOURCE,
          allowWrite: true,
        },
      })
      if (approved.statusCode !== 200) return { approved }
      const code = new URL(
        approved.json<{ redirectTo: string }>().redirectTo,
      ).searchParams.get('code')!
      const exchanged = await call('POST', '/api/oauth/token', {
        payload: {
          grant_type: 'authorization_code',
          code,
          redirect_uri: CALLBACK,
          client_id: clientId,
          code_verifier: verifier,
          resource: RESOURCE,
        },
      })
      expect(exchanged.statusCode, exchanged.body).toBe(200)
      return { approved, clientId, tokens: exchanged.json<TokenPair>() }
    }

    describe('personal access tokens', () => {
      it('reads and writes the labels and notes with the token alone', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const created = await createToken(cookieOf(cookies), 'write')
          expect(created.statusCode, created.body).toBe(201)
          const { id, token } = created.json<{ id: string; token: string }>()

          const [row] = await owner.tx
            .select({ dataKey: personalAccessTokensTable.dataKey })
            .from(personalAccessTokensTable)
            .where(eq(personalAccessTokensTable.id, id))
          expect(row.dataKey).toMatch(/^[A-Za-z0-9_-]+\.uk:v1:/)
          expect(row.dataKey).not.toContain(token)

          const item = await firstItem(token)
          expect(item.rawLabel).toBe(LABEL)

          const edited = await call('PATCH', `/api/transactions/${item.id}`, {
            bearer: token,
            payload: { note: NOTE },
          })
          expect(edited.statusCode, edited.body).toBe(200)
          expect((await firstItem(token)).note).toBe(NOTE)
          const raw = await dump(owner.tx)
          expect(raw).not.toContain('FROMAGERIEZ')
          expect(raw).not.toContain(NOTE)
        })
      })

      it('revoking the token drops its copy', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const created = await createToken(cookieOf(cookies))
          const { id, token } = created.json<{ id: string; token: string }>()
          const revoked = await call('DELETE', `/api/access-tokens/${id}`, {
            cookie: cookieOf(cookies),
          })
          expect(revoked.statusCode).toBe(204)
          const [row] = await owner.tx
            .select({ dataKey: personalAccessTokensTable.dataKey })
            .from(personalAccessTokensTable)
            .where(eq(personalAccessTokensTable.id, id))
          expect(row.dataKey).toBeNull()
          const res = await call('GET', '/api/transactions', { bearer: token })
          expect(res.statusCode).toBe(401)
        })
      })

      it('a token without a copy reads « Verrouillé » and cannot write', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const created = await createToken(cookieOf(cookies), 'write')
          const { id, token } = created.json<{ id: string; token: string }>()
          await owner.tx
            .update(personalAccessTokensTable)
            .set({ dataKey: null })
            .where(eq(personalAccessTokensTable.id, id))
          const item = await firstItem(token)
          expect(item.rawLabel).toBe(LOCKED_TEXT)
          const edited = await call('PATCH', `/api/transactions/${item.id}`, {
            bearer: token,
            payload: { note: NOTE },
          })
          expect(edited.statusCode).toBe(423)
        })
      })

      it('a copy opens with its own token only', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const first = (await createToken(cookieOf(cookies))).json<{
            id: string
            token: string
          }>()
          const second = (await createToken(cookieOf(cookies))).json<{
            id: string
            token: string
          }>()
          const [row] = await owner.tx
            .select({ dataKey: personalAccessTokensTable.dataKey })
            .from(personalAccessTokensTable)
            .where(eq(personalAccessTokensTable.id, first.id))
          await owner.tx
            .update(personalAccessTokensTable)
            .set({ dataKey: row.dataKey })
            .where(eq(personalAccessTokensTable.id, second.id))
          expect((await firstItem(second.token)).rawLabel).toBe(LOCKED_TEXT)
          expect((await firstItem(first.token)).rawLabel).toBe(LABEL)
        })
      })

      it('a locked session cannot make a token (423)', async () => {
        await asOwner(async () => {
          const cookies = await signedIn()
          const res = await createToken(cookieOf(cookies, 'data_key'))
          expect(res.statusCode).toBe(423)
        })
      })
    })

    describe('remote MCP connection (OAuth)', () => {
      it('the code hands the key to the tokens, and each refresh to the next pair', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const { clientId, tokens } = await connect(cookieOf(cookies))
          expect((await firstItem(tokens!.access_token)).rawLabel).toBe(LABEL)

          const codes = await owner.tx
            .select({ dataKey: oauthAuthorizationCodesTable.dataKey })
            .from(oauthAuthorizationCodesTable)
            .where(eq(oauthAuthorizationCodesTable.userId, owner.id))
          expect(codes).toEqual([{ dataKey: null }])

          const refreshed = await call('POST', '/api/oauth/token', {
            payload: {
              grant_type: 'refresh_token',
              refresh_token: tokens!.refresh_token,
              client_id: clientId,
              resource: RESOURCE,
            },
          })
          expect(refreshed.statusCode, refreshed.body).toBe(200)
          const next = refreshed.json<TokenPair>()
          expect((await firstItem(next.access_token)).rawLabel).toBe(LABEL)

          const rows = await owner.tx
            .select({
              kind: oauthTokensTable.kind,
              revokedAt: oauthTokensTable.revokedAt,
              dataKey: oauthTokensTable.dataKey,
            })
            .from(oauthTokensTable)
            .innerJoin(
              oauthGrantsTable,
              eq(oauthGrantsTable.id, oauthTokensTable.grantId),
            )
            .where(eq(oauthGrantsTable.userId, owner.id))
          const spent = rows.filter((r) => r.kind === 'refresh' && r.revokedAt)
          expect(spent).toHaveLength(1)
          expect(spent[0].dataKey).toBeNull()
          for (const row of rows.filter((r) => !r.revokedAt)) {
            expect(row.dataKey).toMatch(/\.uk:v1:/)
          }
        })
      })

      it('revoking the connection drops every copy', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const { tokens } = await connect(cookieOf(cookies))
          const [grant] = await owner.tx
            .select({ id: oauthGrantsTable.id })
            .from(oauthGrantsTable)
            .where(eq(oauthGrantsTable.userId, owner.id))
          const revoked = await call(
            'DELETE',
            `/api/oauth/grants/${grant.id}`,
            {
              cookie: cookieOf(cookies),
            },
          )
          expect(revoked.statusCode, revoked.body).toBe(204)
          const left = await owner.tx
            .select({ dataKey: oauthTokensTable.dataKey })
            .from(oauthTokensTable)
            .where(eq(oauthTokensTable.grantId, grant.id))
          expect(left.length).toBe(2)
          for (const row of left) expect(row.dataKey).toBeNull()
          const res = await call('GET', '/api/transactions', {
            bearer: tokens!.access_token,
          })
          expect(res.statusCode).toBe(401)
        })
      })

      it('a locked session cannot approve a connection (423)', async () => {
        await asOwner(async () => {
          const cookies = await signedIn()
          const { approved } = await connect(cookieOf(cookies, 'data_key'))
          expect(approved.statusCode).toBe(423)
        })
      })
    })

    describe('database rules', () => {
      const refused = (error: unknown) =>
        String((error as { cause?: unknown }).cause ?? error)

      it('drops the copy of a revoked token and refuses a clear one', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          const created = await createToken(cookieOf(cookies))
          const { id } = created.json<{ id: string }>()
          const [row] = await owner.tx
            .select({ dataKey: personalAccessTokensTable.dataKey })
            .from(personalAccessTokensTable)
            .where(eq(personalAccessTokensTable.id, id))
          await owner.tx
            .update(personalAccessTokensTable)
            .set({ revokedAt: new Date(), dataKey: row.dataKey })
            .where(eq(personalAccessTokensTable.id, id))
          const [after] = await owner.tx
            .select({ dataKey: personalAccessTokensTable.dataKey })
            .from(personalAccessTokensTable)
            .where(eq(personalAccessTokensTable.id, id))
          expect(after.dataKey).toBeNull()

          await expect(
            owner.tx.transaction((sp) =>
              sp.insert(personalAccessTokensTable).values({
                userId: owner.id,
                name: 'Clair',
                tokenHash: 'a'.repeat(64),
                tokenPrefix: 'fin_pat_aaaa',
                scope: 'read',
                dataKey: 'a-clear-key',
              }),
            ),
          ).rejects.toSatisfy((error) =>
            /personal_access_tokens_data_key_wrapped/.test(refused(error)),
          )
        })
      })

      it('drops the copy of a used code and of a revoked OAuth token', async () => {
        await asOwner(async (owner) => {
          const cookies = await signedIn()
          await connect(cookieOf(cookies))
          const [grant] = await owner.tx
            .select({ id: oauthGrantsTable.id })
            .from(oauthGrantsTable)
            .where(eq(oauthGrantsTable.userId, owner.id))
          const [live] = await owner.tx
            .select({
              id: oauthTokensTable.id,
              dataKey: oauthTokensTable.dataKey,
            })
            .from(oauthTokensTable)
            .where(eq(oauthTokensTable.grantId, grant.id))
            .limit(1)
          await owner.tx
            .update(oauthTokensTable)
            .set({ revokedAt: new Date() })
            .where(eq(oauthTokensTable.id, live.id))
          const [after] = await owner.tx
            .select({ dataKey: oauthTokensTable.dataKey })
            .from(oauthTokensTable)
            .where(eq(oauthTokensTable.id, live.id))
          expect(after.dataKey).toBeNull()

          const [code] = await owner.tx
            .select({ id: oauthAuthorizationCodesTable.id })
            .from(oauthAuthorizationCodesTable)
            .where(eq(oauthAuthorizationCodesTable.userId, owner.id))
          await owner.tx
            .update(oauthAuthorizationCodesTable)
            .set({ dataKey: live.dataKey })
            .where(eq(oauthAuthorizationCodesTable.id, code.id))
          const [usedCode] = await owner.tx
            .select({ dataKey: oauthAuthorizationCodesTable.dataKey })
            .from(oauthAuthorizationCodesTable)
            .where(eq(oauthAuthorizationCodesTable.id, code.id))
          expect(usedCode.dataKey).toBeNull()
        })
      })
    })
  },
)
