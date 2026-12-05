import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * The database rules of the testers' notice read before a first import
 * (#670, migration 0066): each one gets a write that breaks it. Synthetic
 * rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')

describe.skipIf(!process.env.DATABASE_URL)('privacy notice (database)', () => {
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

  async function user(tx: Tx, email: string, seen: Date | null = null) {
    const [row] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email,
        name: 'Testeur fictif',
        privacyNoticeSeenAt: seen,
      })
      .returning({ id: usersTable.id })
    return row.id
  }

  it('refuses an invited user who has read the notice', async () => {
    await inRollback(async (tx) => {
      await refused(tx, (n) =>
        n.insert(usersTable).values({
          email: 'invite@example.test',
          name: 'Invité fictif',
          status: 'invited',
          privacyNoticeSeenAt: new Date(),
        }),
      )
    })
  })

  it('keeps the notice read once read', async () => {
    await inRollback(async (tx) => {
      const id = await user(tx, 'lu@example.test', new Date('2026-12-01'))
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ privacyNoticeSeenAt: null })
          .where(eq(usersTable.id, id)),
      )
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ privacyNoticeSeenAt: new Date('2026-12-02') })
          .where(eq(usersTable.id, id)),
      )
    })
  })

  it('lets an unread notice be read, and other columns change after', async () => {
    await inRollback(async (tx) => {
      const id = await user(tx, 'pas-lu@example.test')
      await tx
        .update(usersTable)
        .set({ privacyNoticeSeenAt: new Date() })
        .where(eq(usersTable.id, id))
      await tx
        .update(usersTable)
        .set({ name: 'Autre nom' })
        .where(eq(usersTable.id, id))
    })
  })
})
