import '#/load-env'
import { sql } from 'drizzle-orm'
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { APP_ROLE } from '#/database/app-role'
import { DatabaseService } from '#/database/database.service'
import { setOwner } from '#/database/owner-scope'
import * as schema from '#/database/schema'
import { acceptedTerms, usersTable } from '#/user/user.schema'
import { AdminUsageService, shortNames } from './admin-usage.service'

/**
 * The testers' figures (#1683), read as `capi_app`: only testers, by first
 * name, and nothing of their money. Synthetic people, rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const NOW = new Date('2026-12-29T09:00:00.000Z')

describe.skipIf(!process.env.DATABASE_URL)('Admin usage (database)', () => {
  let client: postgres.Sql
  let db: Db

  beforeAll(() => {
    client = postgres(process.env.DATABASE_URL!, { max: 1 })
    db = drizzle(client, { schema })
  })

  afterAll(async () => {
    await client.end()
  })

  const inTransaction = (fn: (tx: Tx) => Promise<void>) =>
    db
      .transaction(async (tx) => {
        await fn(tx)
        throw ROLLBACK
      })
      .catch((error: unknown) => {
        if (error !== ROLLBACK) throw error
      })

  const person = async (
    tx: Tx,
    values: Partial<typeof usersTable.$inferInsert> & { name: string },
  ) => {
    const [{ id }] = await tx
      .insert(usersTable)
      .values({
        ...acceptedTerms(),
        email: `${values.name.replaceAll(' ', '.')}@example.test`,
        createdAt: new Date('2026-12-10T09:00:00.000Z'),
        testerSince: new Date('2026-12-10T09:00:00.000Z'),
        ...values,
      })
      .returning({ id: usersTable.id })
    return id
  }

  it('gives a tester their step, days and blockages, and no one else', () =>
    inTransaction(async (tx) => {
      const adminId = await person(tx, {
        name: 'Admin fictif',
        role: 'admin',
        testerSince: null,
      })
      const tester = await person(tx, { name: 'Camille Fictif' })
      await person(tx, { name: 'Pas testeur', testerSince: null })
      const invited = await person(tx, {
        name: 'Alex Fictif',
        status: 'invited',
        termsAcceptedAt: null,
        termsVersion: null,
        createdAt: new Date('2026-12-28T09:00:00.000Z'),
      })
      // 23:30 in Paris on the 11th: the day is Paris's, not UTC's.
      await tx.insert(schema.invitationsTable).values({
        userId: tester,
        invitedBy: adminId,
        codeHash: 'a'.repeat(64),
        usedAt: new Date('2026-12-11T22:30:00.000Z'),
        expiresAt: new Date('2026-12-20T09:00:00.000Z'),
      })
      await setOwner(tx, tester)
      await tx.insert(schema.accountsTable).values({
        name: 'Livret secret',
        type: 'savings',
        createdAt: new Date('2026-12-12T09:00:00.000Z'),
      })
      const day = { userId: tester, platform: 'app' } as const
      await tx.insert(schema.usageDaysTable).values([
        { ...day, day: '2026-12-13', seconds: 120 },
        { ...day, day: '2026-12-12', seconds: 60 },
      ])
      await tx.insert(schema.usageBlocksTable).values({
        userId: tester,
        day: '2026-12-13',
        block: 'statement_refused',
        screen: 'statements',
        cause: 'pdf_scanned',
        times: 2,
      })
      await tx.insert(schema.usageCountsTable).values(
        ['2026-12-14', '2026-12-21', '2026-12-28'].map((week) => ({
          week,
          kind: 'screen' as const,
          name: 'budget',
          platform: 'app' as const,
          people: 1,
        })),
      )

      await tx.execute(sql.raw(`set local role ${APP_ROLE}`))
      const read = await new AdminUsageService(DatabaseService.within(tx)).read(
        NOW,
      )

      expect(read.today).toBe('2026-12-29')
      expect(read.testers).toEqual([
        {
          id: tester,
          name: 'Camille',
          invitedOn: '2026-12-10',
          joinedOn: '2026-12-11',
          figuresOn: '2026-12-12',
          refused: false,
          days: [
            { day: '2026-12-12', platform: 'app', seconds: 60 },
            { day: '2026-12-13', platform: 'app', seconds: 120 },
          ],
          blocks: [
            {
              day: '2026-12-13',
              block: 'statement_refused',
              screen: 'statements',
              cause: 'pdf_scanned',
              times: 2,
            },
          ],
        },
        {
          id: invited,
          name: 'Alex',
          invitedOn: '2026-12-28',
          joinedOn: null,
          figuresOn: null,
          refused: false,
          days: [],
          blocks: [],
        },
      ])
      // This week and the one before, never older.
      expect(read.counts.map((count) => count.week)).toEqual([
        '2026-12-21',
        '2026-12-28',
      ])
      // Nothing of theirs but the first name.
      expect(JSON.stringify(read)).not.toMatch(/secret|example\.test|Fictif/)
    }))

  it('counts a friend sent a link as invited, until it is taken back', () =>
    inTransaction(async (tx) => {
      const link = (firstName: string, more = {}) => ({
        firstName,
        tester: true,
        codeHash: firstName.padEnd(64, '0'),
        expiresAt: new Date('2027-01-05T09:00:00.000Z'),
        createdAt: new Date('2026-12-29T08:00:00.000Z'),
        ...more,
      })
      await person(tx, { name: 'Lou' })
      await tx
        .insert(schema.invitationsTable)
        .values([
          link('Alix'),
          link('Ange', { tester: false }),
          link('Eden', { revokedAt: NOW }),
        ])
      const { testers } = await new AdminUsageService(
        DatabaseService.within(tx),
      ).read(NOW)
      expect(testers).toMatchObject([
        { name: 'Lou' },
        { name: 'Alix', invitedOn: '2026-12-29', joinedOn: null, days: [] },
      ])
    }))

  it('says who refused, with nothing of their use', () =>
    inTransaction(async (tx) => {
      await person(tx, { name: 'Lou', usageRefusedAt: NOW })
      const { testers } = await new AdminUsageService(
        DatabaseService.within(tx),
      ).read(NOW)
      expect(testers).toMatchObject([{ refused: true, days: [], blocks: [] }])
    }))
})

describe('shortNames', () => {
  it('keeps the first name, and an initial when two share it', () => {
    expect(
      shortNames(['Camille Martin', 'camille durand', 'Sacha', ' Lou  Petit ']),
    ).toEqual(['Camille M.', 'camille D.', 'Sacha', 'Lou'])
    expect(shortNames(['Camille', 'Camille Martin'])).toEqual([
      'Camille',
      'Camille M.',
    ])
  })
})
