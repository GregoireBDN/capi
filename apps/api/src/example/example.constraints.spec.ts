import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { personalAccessTokensTable } from '#/auth/access-tokens/access-tokens.schema'
import { refreshTokensTable } from '#/auth/auth.schema'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'

/**
 * The database rules of the example account (#1538, migration 0145): each
 * one gets a write that breaks it. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const EXAMPLE = {
  ...acceptedTerms(),
  email: 'exemple@capi.invalid',
  name: 'Exemple fictif',
  role: 'example' as const,
}

describe.skipIf(!process.env.DATABASE_URL)('example account (database)', () => {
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

  async function refused(
    tx: Tx,
    write: (nested: Tx) => Promise<unknown>,
    code = '23514',
  ) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { code } })
  }

  const aUser = (tx: Tx) =>
    tx
      .insert(usersTable)
      .values({ ...acceptedTerms(), email: 'user@example.test', name: 'Ami fictif' })
      .returning({ id: usersTable.id })
      .then(([user]) => user.id)

  const theExample = (tx: Tx) =>
    tx
      .insert(usersTable)
      .values(EXAMPLE)
      .returning({ id: usersTable.id })
      .then(([user]) => user.id)

  it('is never an instance’s first account', async () => {
    await inRollback(async (tx) => {
      await refused(tx, (n) => n.insert(usersTable).values(EXAMPLE))
      await aUser(tx)
      await theExample(tx)
    })
  })

  it('is one at most', async () => {
    await inRollback(async (tx) => {
      await aUser(tx)
      await theExample(tx)
      await refused(
        tx,
        (n) =>
          n
            .insert(usersTable)
            .values({ ...EXAMPLE, email: 'exemple-2@capi.invalid' }),
        '23505',
      )
    })
  })

  it('has no password, is no tester and is never suspended', async () => {
    await inRollback(async (tx) => {
      await aUser(tx)
      await refused(tx, (n) =>
        n.insert(usersTable).values({ ...EXAMPLE, passwordHash: 'x' }),
      )
      const id = await theExample(tx)
      for (const change of [
        { passwordHash: 'x' },
        { testerSince: new Date() },
        { disabledAt: new Date() },
      ]) {
        await refused(tx, (n) =>
          n.update(usersTable).set(change).where(eq(usersTable.id, id)),
        )
      }
    })
  })

  it('is never an account that was someone’s, nor becomes one', async () => {
    await inRollback(async (tx) => {
      const userId = await aUser(tx)
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ role: 'example' })
          .where(eq(usersTable.id, userId)),
      )
      const id = await theExample(tx)
      await refused(tx, (n) =>
        n.update(usersTable).set({ role: 'user' }).where(eq(usersTable.id, id)),
      )
    })
  })

  it('gets no session and no access token', async () => {
    await inRollback(async (tx) => {
      await aUser(tx)
      const userId = await theExample(tx)
      await refused(tx, (n) =>
        n.insert(refreshTokensTable).values({
          userId,
          familyId: crypto.randomUUID(),
          tokenHash: 'a'.repeat(64),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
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
    })
  })
})
