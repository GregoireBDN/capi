import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { refreshTokensTable } from '#/auth/auth.schema'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { oauthClientsTable, oauthGrantsTable } from '#/auth/oauth/oauth.schema'
import { APP_ROLE } from '#/database/app-role'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { accountsTable, categoriesTable } from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { adminAuditTable } from './admin-audit.schema'

/**
 * The database rules of the admin page (#560, migration 0068): each one gets
 * a write that breaks it. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const LATER = () => new Date(Date.now() + 60 * 60 * 1000)

describe.skipIf(!process.env.DATABASE_URL)('admin page (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(fn: (tx: Tx) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  }

  async function refused(tx: Tx, write: (nested: Tx) => Promise<unknown>) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { code: '23514' } })
  }

  async function users(tx: Tx) {
    const [admin, user] = await tx
      .insert(usersTable)
      .values([
        {
          ...acceptedTerms(),
          email: 'admin@example.test',
          name: 'Admin fictif',
          role: 'admin',
        },
        { ...acceptedTerms(), email: 'user@example.test', name: 'Ami fictif' },
      ])
      .returning({ id: usersTable.id })
    return { adminId: admin.id, userId: user.id }
  }

  const suspend = (tx: Tx, id: string) =>
    tx
      .update(usersTable)
      .set({ disabledAt: new Date() })
      .where(eq(usersTable.id, id))

  it('never suspends an admin', async () => {
    await inRollback(async (tx) => {
      const { adminId } = await users(tx)
      await refused(tx, (n) => suspend(n, adminId))
    })
  })

  it('never suspends an invited user', async () => {
    await inRollback(async (tx) => {
      const [invited] = await tx
        .insert(usersTable)
        .values({ email: 'i@example.test', name: 'Invité', status: 'invited' })
        .returning({ id: usersTable.id })
      await refused(tx, (n) => suspend(n, invited.id))
    })
  })

  it('keeps the last admin: never demoted while others exist', async () => {
    await inRollback(async (tx) => {
      const { adminId } = await users(tx)
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ role: 'user' })
          .where(eq(usersTable.id, adminId)),
      )
    })
  })

  it('gives an admin account no private row (#704)', async () => {
    await inRollback(async (tx) => {
      const { adminId } = await users(tx)
      await setOwner(tx, adminId)
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      await refused(tx, (n) =>
        n
          .insert(accountsTable)
          .values({ name: 'Compte fictif', type: 'checking' }),
      )
      await refused(tx, (n) =>
        n.insert(categoriesTable).values({
          name: 'Catégorie fictive',
          slug: 'fictive',
          kind: 'expense',
        }),
      )
    })
  })

  it('never makes an account that holds data an admin (#704)', async () => {
    await inRollback(async (tx) => {
      const { userId } = await users(tx)
      await setOwner(tx, userId)
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      await tx
        .insert(accountsTable)
        .values({ name: 'Compte fictif', type: 'checking' })
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ role: 'admin' })
          .where(eq(usersTable.id, userId)),
      )
    })
  })

  it('makes an account without data an admin', async () => {
    await inRollback(async (tx) => {
      const { userId } = await users(tx)
      await tx
        .update(usersTable)
        .set({ role: 'admin' })
        .where(eq(usersTable.id, userId))
    })
  })

  it('gives a suspended user no session, token or grant', async () => {
    await inRollback(async (tx) => {
      const { userId } = await users(tx)
      await suspend(tx, userId)
      await refused(tx, (n) =>
        n.insert(refreshTokensTable).values({
          userId,
          familyId: crypto.randomUUID(),
          tokenHash: 'a'.repeat(64),
          expiresAt: LATER(),
        }),
      )
      await refused(tx, (n) =>
        n.insert(personalAccessTokensTable).values({
          userId,
          name: 'Script fictif',
          tokenHash: 'b'.repeat(64),
          tokenPrefix: 'fin_pat_bbbb',
          scope: 'read',
        }),
      )
      const [client] = await tx
        .insert(oauthClientsTable)
        .values({
          clientId: 'client-fictif',
          clientName: 'Client fictif',
          redirectUris: ['https://example.test/cb'],
        })
        .returning({ id: oauthClientsTable.id })
      await refused(tx, (n) =>
        n.insert(oauthGrantsTable).values({
          userId,
          clientId: client.id,
          scope: 'read',
          resource: 'https://example.test/mcp',
          expiresAt: LATER(),
        }),
      )
    })
  })

  it('revokes everything in the statement that suspends', async () => {
    await inRollback(async (tx) => {
      const { userId } = await users(tx)
      await tx.insert(refreshTokensTable).values({
        userId,
        familyId: crypto.randomUUID(),
        tokenHash: 'c'.repeat(64),
        expiresAt: LATER(),
      })
      await tx.insert(personalAccessTokensTable).values({
        userId,
        name: 'Script fictif',
        tokenHash: 'd'.repeat(64),
        tokenPrefix: 'fin_pat_dddd',
        scope: 'read',
      })
      await suspend(tx, userId)
      const [session] = await tx
        .select()
        .from(refreshTokensTable)
        .where(eq(refreshTokensTable.userId, userId))
      const [token] = await tx
        .select()
        .from(personalAccessTokensTable)
        .where(eq(personalAccessTokensTable.userId, userId))
      expect(session.revokedReason).toBe('suspended')
      expect(token.revokedAt).not.toBeNull()
    })
  })

  it('never rewrites a journal line, only lets its admin go', async () => {
    await inRollback(async (tx) => {
      const { adminId, userId } = await users(tx)
      const [line] = await tx
        .insert(adminAuditTable)
        .values({ adminId, action: 'suspend', targetUserId: userId })
        .returning({ id: adminAuditTable.id })
      await refused(tx, (n) =>
        n
          .update(adminAuditTable)
          .set({ action: 'delete_user' })
          .where(eq(adminAuditTable.id, line.id)),
      )
      await refused(tx, (n) =>
        n
          .update(adminAuditTable)
          .set({ adminId: userId })
          .where(eq(adminAuditTable.id, line.id)),
      )
      await tx
        .update(adminAuditTable)
        .set({ adminId: null })
        .where(eq(adminAuditTable.id, line.id))
    })
  })
})
