import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import { TERMS_VERSION } from '#/legal/terms-version'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * The database rules of the accepted terms (#761, migration 0081): each one
 * gets a write that breaks it. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

describe.skipIf(!process.env.DATABASE_URL)('accepted terms (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 2 })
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

  async function user(tx: Tx, email: string, version = TERMS_VERSION) {
    const [row] = await tx
      .insert(usersTable)
      .values({
        email,
        name: 'Testeur fictif',
        termsAcceptedAt: new Date('2026-12-01'),
        termsVersion: version,
      })
      .returning({ id: usersTable.id })
    return row.id
  }

  it('refuses an active user without the terms, or with half of them', async () => {
    await inRollback(async (tx) => {
      await refused(tx, (n) =>
        n
          .insert(usersTable)
          .values({ email: 'sans@example.test', name: 'Sans conditions' }),
      )
      await refused(tx, (n) =>
        n.insert(usersTable).values({
          email: 'date@example.test',
          name: 'Date seule',
          termsAcceptedAt: new Date(),
        }),
      )
      await refused(tx, (n) =>
        n.insert(usersTable).values({
          email: 'version@example.test',
          name: 'Version seule',
          termsVersion: TERMS_VERSION,
        }),
      )
    })
  })

  it('refuses an invited user who has accepted them', async () => {
    await inRollback(async (tx) => {
      await refused(tx, (n) =>
        n.insert(usersTable).values({
          email: 'invite@example.test',
          name: 'Invité fictif',
          status: 'invited',
          ...acceptedTerms(),
        }),
      )
    })
  })

  it('refuses activating an invited user without the terms', async () => {
    await inRollback(async (tx) => {
      const [invited] = await tx
        .insert(usersTable)
        .values({
          email: 'invite@example.test',
          name: 'Invité fictif',
          status: 'invited',
        })
        .returning({ id: usersTable.id })
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ status: 'active' })
          .where(eq(usersTable.id, invited.id)),
      )
    })
  })

  it('keeps an acceptance: no clearing, no older version, no new date', async () => {
    await inRollback(async (tx) => {
      const id = await user(tx, 'accepte@example.test')
      const set =
        (values: Partial<typeof usersTable.$inferInsert>) => (n: Tx) =>
          n.update(usersTable).set(values).where(eq(usersTable.id, id))
      await refused(tx, set({ termsAcceptedAt: null, termsVersion: null }))
      await refused(
        tx,
        set({ termsVersion: '2026-01-01', termsAcceptedAt: new Date() }),
      )
      await refused(tx, set({ termsAcceptedAt: new Date('2026-12-02') }))
    })
  })

  it('lets newer terms be accepted, and other columns change after', async () => {
    await inRollback(async (tx) => {
      const id = await user(tx, 'ancien@example.test', '2026-12-04')
      await tx
        .update(usersTable)
        .set(acceptedTerms())
        .where(eq(usersTable.id, id))
      await tx
        .update(usersTable)
        .set({ name: 'Autre nom' })
        .where(eq(usersTable.id, id))
      const [row] = await tx
        .select({ version: usersTable.termsVersion })
        .from(usersTable)
        .where(eq(usersTable.id, id))
      expect(row.version).toBe(TERMS_VERSION)
    })
  })
})
