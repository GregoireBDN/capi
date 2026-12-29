import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  CAUSES_OF,
  keysOf,
  USAGE_CAUSES,
  USAGE_GESTURES,
  USAGE_SCREENS,
} from '@capi/shared/usage'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import {
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
} from '#/database/schema/usage.schema'

/**
 * The database rules of the testers' counters (#1523, migration 0137): each
 * one gets a write that breaks it. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const DAY = '2026-12-29'
/** The Monday of that week. */
const WEEK = '2026-12-28'

describe.skipIf(!process.env.DATABASE_URL)('usage counters (database)', () => {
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

  let people = 0
  async function person(
    tx: Tx,
    values: Partial<typeof usersTable.$inferInsert> = {},
  ): Promise<string> {
    people += 1
    const [user] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email: `tester-${people}@example.test`,
        name: 'Personne fictive',
        testerSince: new Date(),
        ...values,
      })
      .returning({ id: usersTable.id })
    return user.id
  }

  const day = (userId: string) => ({
    userId,
    day: DAY,
    platform: 'app' as const,
    seconds: 60,
  })
  const block = (userId: string) => ({
    userId,
    day: DAY,
    block: 'statement_refused' as const,
    screen: 'statements' as const,
    cause: 'format_unknown' as const,
    times: 1,
  })
  const countOf = {
    week: WEEK,
    kind: 'screen' as const,
    name: 'home',
    platform: 'app' as const,
    people: 1,
  }

  const named = async (tx: Tx, userId: string) => [
    ...(await tx
      .select({ day: usageDaysTable.day })
      .from(usageDaysTable)
      .where(eq(usageDaysTable.userId, userId))),
    ...(await tx
      .select({ day: usageBlocksTable.day })
      .from(usageBlocksTable)
      .where(eq(usageBlocksTable.userId, userId))),
  ]

  it('never makes a tester of an admin, nor a refusal', async () => {
    await inRollback(async (tx) => {
      const adminId = await person(tx, { role: 'admin', testerSince: null })
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ testerSince: new Date() })
          .where(eq(usersTable.id, adminId)),
      )
      await refused(tx, (n) =>
        n
          .update(usersTable)
          .set({ usageRefusedAt: new Date() })
          .where(eq(usersTable.id, adminId)),
      )
    })
  })

  it.each([
    ['someone who is not a tester', { testerSince: null }],
    ['a tester who refused', { usageRefusedAt: new Date() }],
  ])('writes nothing for %s', async (_who, values) => {
    await inRollback(async (tx) => {
      const userId = await person(tx, values)
      await refused(tx, (n) => n.insert(usageDaysTable).values(day(userId)))
      await refused(tx, (n) => n.insert(usageBlocksTable).values(block(userId)))
      // Nor by handing them a tester's row.
      const testerId = await person(tx)
      await tx.insert(usageDaysTable).values(day(testerId))
      await tx.insert(usageBlocksTable).values(block(testerId))
      await refused(tx, (n) => n.update(usageDaysTable).set({ userId }))
      await refused(tx, (n) => n.update(usageBlocksTable).set({ userId }))
    })
  })

  it.each([
    ['refuses', { usageRefusedAt: new Date() }],
    ['is no longer a tester', { testerSince: null }],
  ])('deletes what was counted when a tester %s', async (_when, change) => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      const otherId = await person(tx)
      for (const id of [userId, otherId]) {
        await tx.insert(usageDaysTable).values(day(id))
        await tx.insert(usageBlocksTable).values(block(id))
      }
      await tx.update(usersTable).set(change).where(eq(usersTable.id, userId))
      expect(await named(tx, userId)).toEqual([])
      expect(await named(tx, otherId)).toHaveLength(2)
    })
  })

  it('keeps what was counted when anything else changes', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      await tx.insert(usageDaysTable).values(day(userId))
      await tx
        .update(usersTable)
        .set({ name: 'Autre nom', testerSince: new Date() })
        .where(eq(usersTable.id, userId))
      expect(await named(tx, userId)).toHaveLength(1)
    })
  })

  it('deletes them with the account', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      await tx.insert(usageDaysTable).values(day(userId))
      await tx.insert(usageBlocksTable).values(block(userId))
      await tx.delete(usersTable).where(eq(usersTable.id, userId))
      expect(await named(tx, userId)).toEqual([])
    })
  })

  it('refuses an unknown name everywhere', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      const unknown = 'CB CAFE 4,50' as never
      await refused(tx, (n) =>
        n.insert(usageDaysTable).values({ ...day(userId), platform: unknown }),
      )
      for (const column of ['block', 'screen', 'cause'])
        await refused(tx, (n) =>
          n
            .insert(usageBlocksTable)
            .values({ ...block(userId), [column]: unknown }),
        )
      for (const column of ['kind', 'name', 'platform'])
        await refused(tx, (n) =>
          n.insert(usageCountsTable).values({ ...countOf, [column]: unknown }),
        )
      // A gesture's name is not a page's.
      await refused(tx, (n) =>
        n
          .insert(usageCountsTable)
          .values({ ...countOf, name: 'statement_added' }),
      )
    })
  })

  it('refuses a cause of another blockage', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      await refused(tx, (n) =>
        n
          .insert(usageBlocksTable)
          .values({ ...block(userId), cause: 'password_wrong' }),
      )
    })
  })

  it('refuses a count out of range, and a week that is not a Monday', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      for (const seconds of [-1, 86_401])
        await refused(tx, (n) =>
          n.insert(usageDaysTable).values({ ...day(userId), seconds }),
        )
      await refused(tx, (n) =>
        n.insert(usageBlocksTable).values({ ...block(userId), times: 0 }),
      )
      await refused(tx, (n) =>
        n.insert(usageCountsTable).values({ ...countOf, people: 0 }),
      )
      await refused(tx, (n) =>
        n.insert(usageCountsTable).values({ ...countOf, week: DAY }),
      )
    })
  })

  it('accepts every name of the shared lists', async () => {
    // A name added to `@capi/shared/usage` needs a migration of the checks.
    await inRollback(async (tx) => {
      const userId = await person(tx)
      await tx.insert(usageBlocksTable).values(
        keysOf(CAUSES_OF).flatMap((name) =>
          CAUSES_OF[name].map((cause) => ({
            ...block(userId),
            block: name,
            cause,
          })),
        ),
      )
      await tx.insert(usageBlocksTable).values(
        keysOf(USAGE_SCREENS)
          .filter((screen) => screen !== 'statements')
          .map((screen) => ({ ...block(userId), screen })),
      )
      await tx.insert(usageCountsTable).values([
        ...keysOf(USAGE_SCREENS).map((name) => ({ ...countOf, name })),
        ...keysOf(USAGE_GESTURES).map((name) => ({
          ...countOf,
          kind: 'gesture' as const,
          name,
        })),
      ])
      expect(await named(tx, userId)).toHaveLength(
        Object.values(CAUSES_OF).flat().length +
          keysOf(USAGE_SCREENS).length -
          1,
      )
      expect(keysOf(USAGE_CAUSES).length).toBeGreaterThan(0)
    })
  })

  it('keeps no time and nobody in the weekly counts', async () => {
    const columns = await db.execute<{ table_name: string; name: string }>(sql`
      select table_name, column_name as name
        from information_schema.columns
       where table_schema = 'public'
         and table_name in ('usage_counts', 'usage_days', 'usage_blocks')
       order by 1, ordinal_position
    `)
    const of = (table: string) =>
      columns.filter((c) => c.table_name === table).map((c) => c.name)
    expect(of('usage_counts')).toEqual([
      'week',
      'kind',
      'name',
      'platform',
      'people',
    ])
    expect(of('usage_days')).toEqual(['user_id', 'day', 'platform', 'seconds'])
    expect(of('usage_blocks')).toEqual([
      'user_id',
      'day',
      'block',
      'screen',
      'cause',
      'times',
    ])
  })
})
