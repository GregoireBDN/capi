import { count, eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import {
  MAX_OAUTH_CLIENTS,
  OAUTH_PENDING_CLIENT_GRACE_MS,
  OAUTH_REGISTRATIONS_PER_MINUTE,
} from './oauth.constants'
import {
  oauthAuditTable,
  oauthClientsTable,
  oauthGrantsTable,
} from './oauth.schema'
import { OAuthError, OAuthService } from './oauth.service'
import type { RemoteMcpConfig } from './remote-mcp.config'

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const REDIRECT_URI = 'https://claude.ai/api/mcp/auth_callback'
const MINUTE_MS = 60_000
const DAY_MS = 24 * 60 * MINUTE_MS

const config: RemoteMcpConfig = {
  enabled: true,
  issuer: 'https://capi-mcp.example.test',
  resource: 'https://capi-mcp.example.test/mcp',
  authorizationEndpoint: 'https://capi.example.test/connexion-mcp',
  redirectUris: [REDIRECT_URI],
}

const body = { client_name: 'Claude', redirect_uris: [REDIRECT_URI] }

/**
 * #836: a flood of registrations never evicts a client a consent may still
 * be waiting for, nor a live connection; it gets 429s instead.
 */
describe.skipIf(!process.env.DATABASE_URL)(
  'OAuth client eviction (#836)',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client?.end()
    })

    async function inTransaction(
      fn: (tx: Db, oauth: () => OAuthService) => Promise<void>,
    ) {
      await db
        .transaction(async (tx) => {
          // Start from no client at all, whatever the database holds.
          await tx.delete(oauthClientsTable)
          const database = { db: tx } as unknown as DatabaseService
          await fn(tx, () => new OAuthService(database, config))
          throw ROLLBACK
        })
        .catch((error: unknown) => {
          if (error !== ROLLBACK) throw error
        })
    }

    /** Inserts `n` clients registered at `createdAt`, returns their ids. */
    async function seedClients(tx: Db, n: number, createdAt: Date) {
      const rows = await tx
        .insert(oauthClientsTable)
        .values(
          Array.from({ length: n }, (_, i) => ({
            clientId: `fin_cli_seed_${createdAt.getTime()}_${i}`,
            clientName: 'Seed',
            redirectUris: [REDIRECT_URI],
            createdAt,
          })),
        )
        .returning({ id: oauthClientsTable.id })
      return rows.map((row) => row.id)
    }

    async function exists(tx: Db, id: string) {
      const [{ n }] = await tx
        .select({ n: count() })
        .from(oauthClientsTable)
        .where(eq(oauthClientsTable.id, id))
      return n === 1
    }

    /** Registers `n` clients, `perMinute` a minute from `start`. */
    async function flood(
      service: OAuthService,
      n: number,
      start: Date,
      perMinute: number,
    ) {
      const refused: OAuthError[] = []
      for (let i = 0; i < n; i++) {
        const at = new Date(
          start.getTime() + Math.floor(i / perMinute) * MINUTE_MS + i,
        )
        try {
          await service.registerClient(body, at)
        } catch (error) {
          if (!(error instanceof OAuthError)) throw error
          refused.push(error)
        }
      }
      return refused
    }

    it('keeps a client registered a minute ago through 60 registrations', async () => {
      await inTransaction(async (tx, oauth) => {
        const now = new Date()
        await seedClients(
          tx,
          MAX_OAUTH_CLIENTS - 2,
          new Date(now.getTime() - 5 * MINUTE_MS),
        )
        const service = oauth()
        const pending = await service.registerClient(
          body,
          new Date(now.getTime() - MINUTE_MS),
        )
        const refused = await flood(oauth(), 60, now, 20)
        const [row] = await tx
          .select({ id: oauthClientsTable.id })
          .from(oauthClientsTable)
          .where(eq(oauthClientsTable.clientId, pending.client_id))
        expect(row).toBeDefined()
        // The first one took the last free place; the 59 others are 429s.
        expect(refused).toHaveLength(59)
        expect(refused.every((error) => error.status === 429)).toBe(true)
        expect(refused[0].error).toBe('temporarily_unavailable')
        expect(refused[0].retryAfterSeconds).toBeGreaterThan(0)
      })
    })

    it('evicts a never-connected client older than the window', async () => {
      await inTransaction(async (tx, oauth) => {
        const now = new Date()
        const [stale] = await seedClients(
          tx,
          1,
          new Date(now.getTime() - OAUTH_PENDING_CLIENT_GRACE_MS - MINUTE_MS),
        )
        await seedClients(
          tx,
          MAX_OAUTH_CLIENTS - 1,
          new Date(now.getTime() - 5 * MINUTE_MS),
        )
        await oauth().registerClient(body, now)
        expect(await exists(tx, stale)).toBe(false)
        const [{ n }] = await tx.select({ n: count() }).from(oauthClientsTable)
        expect(n).toBe(MAX_OAUTH_CLIENTS)
      })
    })

    it('counts only live grants as connected, and keeps a journal still kept', async () => {
      await inTransaction(async (tx, oauth) => {
        const now = new Date()
        const old = new Date(now.getTime() - 30 * DAY_MS)
        const [user] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'eviction@example.test',
            name: 'Eviction Test',
            emailVerifiedAt: now,
          })
          .returning({ id: usersTable.id })
        const [live, revoked, expired, journaled] = await seedClients(
          tx,
          4,
          old,
        )
        const grant = (clientId: string, extra: object) => ({
          userId: user.id,
          clientId,
          scope: 'read' as const,
          resource: config.resource,
          expiresAt: new Date(now.getTime() + DAY_MS),
          ...extra,
        })
        await tx
          .insert(oauthGrantsTable)
          .values([
            grant(live, {}),
            grant(revoked, { revokedAt: old }),
            grant(expired, { expiresAt: new Date(now.getTime() - DAY_MS) }),
          ])
        const [journaledGrant] = await tx
          .insert(oauthGrantsTable)
          .values(grant(journaled, { revokedAt: old }))
          .returning({ id: oauthGrantsTable.id })
        await tx.insert(oauthAuditTable).values({
          grantId: journaledGrant.id,
          method: 'GET',
          route: '/api/accounts',
          statusCode: 200,
        })
        // Full: the 4 old ones and young ones a consent may wait for.
        await seedClients(
          tx,
          MAX_OAUTH_CLIENTS - 4,
          new Date(now.getTime() - MINUTE_MS),
        )

        const service = oauth()
        await service.registerClient(body, now)
        await service.registerClient(body, new Date(now.getTime() + 1))
        await expect(
          service.registerClient(body, new Date(now.getTime() + 2)),
        ).rejects.toMatchObject({ status: 429 })

        expect(await exists(tx, live)).toBe(true)
        expect(await exists(tx, revoked)).toBe(false)
        expect(await exists(tx, expired)).toBe(false)
        expect(await exists(tx, journaled)).toBe(true)
      })
    })

    it('refuses registrations past the instance limit, whatever the address', async () => {
      await inTransaction(async (_tx, oauth) => {
        const service = oauth()
        const start = new Date(
          Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS + 10_000,
        )
        const refused = await flood(
          service,
          OAUTH_REGISTRATIONS_PER_MINUTE + 5,
          start,
          OAUTH_REGISTRATIONS_PER_MINUTE + 5,
        )
        expect(refused).toHaveLength(5)
        expect(refused[0]).toMatchObject({
          status: 429,
          retryAfterSeconds: 50,
        })
        // The next minute opens again.
        await service.registerClient(
          body,
          new Date(start.getTime() + MINUTE_MS),
        )
      })
    })
  },
)
