import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { UsageRetentionJob } from './usage-retention.job'
import {
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
} from '#/database/schema/usage.schema'

/**
 * How long the testers' counters are kept (#1523): 3 months with a name, 13
 * without, the job reading as `capi_app`. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-29T09:00:00.000Z')

describe.skipIf(!process.env.DATABASE_URL)('Usage retention (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  it('removes what is older, and keeps the last day', async () => {
    await db
      .transaction(async (tx) => {
        const [{ userId }] = await tx
          .insert(usersTable)
          .values({
            ...acceptedTerms(),
            email: 'tester@example.test',
            name: 'Personne fictive',
            testerSince: new Date('2026-09-01T09:00:00.000Z'),
          })
          .returning({ userId: usersTable.id })
        const days = ['2026-09-28', '2026-09-29', '2026-12-29']
        await tx.insert(usageDaysTable).values(
          days.map((day) => ({
            userId,
            day,
            platform: 'app' as const,
            seconds: 60,
          })),
        )
        await tx.insert(usageBlocksTable).values(
          days.map((day) => ({
            userId,
            day,
            block: 'page_failed' as const,
            screen: 'home' as const,
            cause: 'server_error' as const,
            times: 1,
          })),
        )
        // Mondays on each side of 2025-11-29.
        await tx.insert(usageCountsTable).values(
          ['2025-11-24', '2025-12-01'].map((week) => ({
            week,
            kind: 'screen' as const,
            name: 'home',
            platform: 'app' as const,
            people: 2,
          })),
        )

        await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
        const job = new UsageRetentionJob(DatabaseService.within(tx))
        expect(await job.run(NOW)).toBe(3)
        expect(await job.run(NOW)).toBe(0)

        const kept = await tx
          .select({ day: usageDaysTable.day })
          .from(usageDaysTable)
          .orderBy(usageDaysTable.day)
        expect(kept.map((row) => row.day)).toEqual(['2026-09-29', '2026-12-29'])
        const weeks = await tx
          .select({ week: usageCountsTable.week })
          .from(usageCountsTable)
        expect(weeks).toEqual([{ week: '2025-12-01' }])
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })
  })
})
