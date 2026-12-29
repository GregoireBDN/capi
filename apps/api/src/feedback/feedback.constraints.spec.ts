import '#/load-env'
import { eq, sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  FEEDBACK_KINDS,
  FEEDBACK_STATES,
  type FeedbackKind,
} from '@capi/shared/feedback'
import { keysOf, USAGE_PLATFORMS, USAGE_SCREENS } from '@capi/shared/usage'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { testerFeedbackTable } from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { FeedbackRetentionJob } from './feedback-retention.job'

/**
 * The database rules of what testers send (#1685), each with a write that
 * breaks it, and how long it is kept. Synthetic rows, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const ROW = {
  kind: 'bug',
  text: 'Des mots fictifs',
  platform: 'app',
} as const

describe.skipIf(!process.env.DATABASE_URL)('Feedback (database)', () => {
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

  /** A new user, the transaction's owner. */
  async function person(
    tx: Tx,
    values: Partial<typeof usersTable.$inferInsert> = {},
  ): Promise<string> {
    const [user] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email: 'tester@example.test',
        name: 'Personne fictive',
        testerSince: new Date(),
        ...values,
      })
      .returning({ id: usersTable.id })
    await setOwner(tx, user.id)
    return user.id
  }

  async function refused(tx: Tx, write: (nested: Tx) => Promise<unknown>) {
    await expect(
      tx.transaction(async (nested) => {
        await write(nested)
      }),
    ).rejects.toMatchObject({ cause: { code: '23514' } })
  }

  it('takes every kind, state, page and platform of the lists', async () => {
    await inRollback(async (tx) => {
      await person(tx)
      const rows = [
        ...keysOf(FEEDBACK_KINDS).map((kind) => ({ ...ROW, kind })),
        ...keysOf(FEEDBACK_STATES).map((state) => ({
          ...ROW,
          state,
          settledAt: state === 'done' ? new Date() : null,
        })),
        ...keysOf(USAGE_SCREENS).map((screen) => ({ ...ROW, screen })),
        ...USAGE_PLATFORMS.map((platform) => ({ ...ROW, platform })),
      ]
      await tx.insert(testerFeedbackTable).values(rows)
    })
  })

  it.each([
    ['an unknown kind', { kind: 'colère' as FeedbackKind }],
    ['an unknown page', { screen: '/transactions/42' as never }],
    ['an unknown platform', { platform: 'montre' as never }],
    ['an unknown state', { state: 'perdu' as never }],
    ['nothing said', { text: null }],
    [
      'a missed question with a picture',
      { kind: 'answer' as const, picture: 'AAAA' },
    ],
    [
      'a missed question without its words',
      { kind: 'answer' as const, text: null, picture: 'AAAA' },
    ],
    ['a picture too large', { picture: 'A'.repeat(600_000) }],
    ['a version too long', { appVersion: '1'.repeat(41) }],
    ['an empty device', { device: '' }],
    ['settled without its day', { state: 'done' as const }],
    ['a settled day while open', { settledAt: new Date() }],
  ])('refuses %s', async (_what, change) => {
    await inRollback(async (tx) => {
      await person(tx)
      await refused(tx, (nested) =>
        nested.insert(testerFeedbackTable).values({ ...ROW, ...change }),
      )
    })
  })

  it('refuses words or a picture in clear', async () => {
    await inRollback(async (tx) => {
      await person(tx)
      await tx.insert(testerFeedbackTable).values(ROW)
      for (const column of ['text', 'picture']) {
        await refused(tx, (nested) =>
          nested.execute(
            sql`update tester_feedback set ${sql.identifier(column)} = 'en clair'`,
          ),
        )
      }
    })
  })

  it.each([
    ['someone who is not a tester', { testerSince: null }],
    ['an admin', { testerSince: null, role: 'admin' as const }],
  ])('refuses one from %s', async (_who, values) => {
    await inRollback(async (tx) => {
      await person(tx, values)
      await refused(tx, (nested) =>
        nested.insert(testerFeedbackTable).values(ROW),
      )
    })
  })

  it('goes with the account', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      await tx.insert(testerFeedbackTable).values(ROW)
      await tx.delete(usersTable).where(eq(usersTable.id, userId))
      expect(await tx.select().from(testerFeedbackTable)).toEqual([])
    })
  })

  it('goes 90 days after it was settled, never before', async () => {
    await inRollback(async (tx) => {
      const userId = await person(tx)
      const now = new Date('2026-12-29T09:00:00.000Z')
      const daysAgo = (days: number) =>
        new Date(now.getTime() - days * 86_400_000)
      await tx.insert(testerFeedbackTable).values([
        { ...ROW, state: 'done', settledAt: daysAgo(91) },
        { ...ROW, state: 'done', settledAt: daysAgo(89) },
        { ...ROW, state: 'todo', createdAt: daysAgo(400) },
      ])
      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      const job = new FeedbackRetentionJob(DatabaseService.within(tx))
      expect(await job.run(now)).toBe(1)
      expect(await job.run(now)).toBe(0)
      await setOwner(tx, userId)
      const left = await tx
        .select({ state: testerFeedbackTable.state })
        .from(testerFeedbackTable)
        .orderBy(testerFeedbackTable.state)
      expect(left).toEqual([{ state: 'done' }, { state: 'todo' }])
    })
  })
})
