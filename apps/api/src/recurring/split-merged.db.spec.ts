import { asSpecOwner } from '#/database/testing/spec-owner'
import '#/load-env'
import { eq } from 'drizzle-orm'
import { drizzle, PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import * as schema from '#/database/schema'
import {
  accountsTable,
  type InsertRecurringItem,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { bankRows } from '#/transactions/testing/bank-rows'
import { manualDedupeHash } from '#/transactions/manual-transactions.service'
import { RecurringService } from './recurring.service'

/**
 * An item that held every Apple charge (#1832) keeps the price it follows;
 * the other subscription is then followed on its own. Synthetic rows only,
 * each test rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
const TODAY = '2026-12-31'
const APPLE = 'PAIEMENT CB 2112 CORK APPLE COM/BILL CARTE 0000'
/** iCloud every month on the 21st, then the developer programme. */
const CHARGES: [string, number][] = [
  ['2026-09-21', -299],
  ['2026-10-21', -299],
  ['2026-11-21', -299],
  ['2026-12-21', -299],
  ['2026-12-16', -9_900],
]

interface Fixture {
  tx: Tx
  recurring: RecurringService
  /** The rows' ids, oldest first. */
  charges: string[]
  /** More Apple rows on the account. */
  bank: (rows: [string, number][]) => Promise<{ id: string }[]>
  /** The item as it was before the split: key « APPLE », 99 € a week. */
  merged: (values?: Partial<InsertRecurringItem>) => Promise<string>
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Splitting a merged Apple item (#1832)',
  () => {
    let client: postgres.Sql
    let db: Db

    beforeAll(() => {
      client = postgres(process.env.DATABASE_URL!, { max: 1 })
      db = drizzle(client, { schema })
    })

    afterAll(async () => {
      await client.end()
    })

    async function withFixture(fn: (f: Fixture) => Promise<void>) {
      await db
        .transaction(async (tx) => {
          await asSpecOwner(tx)
          const [account] = await tx
            .insert(accountsTable)
            .values({ name: 'Compte test', type: 'checking' })
            .returning({ id: accountsTable.id })
          let hashes = 0
          const bank = async (rows: [string, number][]) =>
            tx
              .insert(transactionsTable)
              .values(
                await bankRows(
                  tx,
                  rows.map(([bookingDate, amountCents]) => ({
                    accountId: account.id,
                    bookingDate,
                    amountCents,
                    rawLabel: APPLE,
                    kind: 'expense' as const,
                    dedupeHash: `split-merged-${++hashes}`,
                  })),
                ),
              )
              .returning({ id: transactionsTable.id })
          const rows = await bank(CHARGES)
          await fn({
            tx,
            recurring: new RecurringService({ db: tx } as never),
            charges: rows.map((row) => row.id),
            bank,
            merged: async (values) => {
              const [item] = await tx
                .insert(recurringItemsTable)
                .values({
                  accountId: account.id,
                  merchantKey: 'APPLE',
                  direction: 'debit',
                  name: 'Apple',
                  status: 'confirmed',
                  isFixedCost: true,
                  isSubscription: true,
                  cadence: 'weekly',
                  amountType: 'fixed',
                  typicalAmountCents: 9_900,
                  confidence: 0.5,
                  lastSeenDate: '2026-12-16',
                  nextExpectedDate: '2026-12-23',
                  ...values,
                })
                .returning({ id: recurringItemsTable.id })
              return item.id
            },
          })
          throw ROLLBACK
        })
        .catch((error) => {
          if (error !== ROLLBACK) throw error
        })
    }

    it('keeps the monthly price, then lets the yearly payment be followed', async () => {
      await withFixture(async (f) => {
        const id = await f.merged()
        await f.recurring.splitMerged(TODAY)
        expect(await f.recurring.list(undefined, TODAY)).toMatchObject([
          {
            id,
            merchantKey: 'APPLE 2,99',
            name: 'Apple 2,99 €',
            status: 'confirmed',
            cadence: 'monthly',
            typicalAmountCents: 299,
            occurrenceCount: 4,
            nextExpectedDate: '2027-01-21',
          },
        ])
        const { itemId } = await f.recurring.declarePrepaid({
          transactionId: f.charges[4],
          termMonths: 12,
        })
        expect(itemId).not.toBe(id)
        const items = await f.recurring.list('confirmed', TODAY)
        expect(items).toHaveLength(2)
        expect(items.find((item) => item.id === itemId)).toMatchObject({
          name: 'Apple 99,00 €',
          typicalAmountCents: 9_900,
          renewalDate: '2027-12-16',
          monthlyEquivalentCents: 825,
        })
      })
    })

    it('keeps a name the owner chose, and moves only once', async () => {
      await withFixture(async (f) => {
        const id = await f.merged({ name: 'iCloud' })
        await f.recurring.splitMerged(TODAY)
        await f.recurring.splitMerged(TODAY)
        expect(await f.recurring.findOne(id, TODAY)).toMatchObject({
          name: 'iCloud',
          merchantKey: 'APPLE 2,99',
        })
      })
    })

    it('gives a prepaid item the price of its payment', async () => {
      await withFixture(async (f) => {
        const id = await f.merged({ termMonths: 12, cadence: 'yearly' })
        await f.tx
          .update(transactionsTable)
          .set({ prepaidItemId: id })
          .where(eq(transactionsTable.id, f.charges[4]))
        await f.recurring.splitMerged(TODAY)
        expect(await f.recurring.list(undefined, TODAY)).toMatchObject([
          { merchantKey: 'APPLE 2,99', status: 'suggested' },
          { id, merchantKey: 'APPLE 99,00', status: 'confirmed' },
        ])
      })
    })

    it('offers the monthly price once the yearly one has left, not the single payments', async () => {
      await withFixture(async (f) => {
        // The yearly payment followed by hand first, and flagged one-off.
        const id = await f.merged({ termMonths: 12, cadence: 'yearly' })
        await f.tx
          .update(transactionsTable)
          .set({ prepaidItemId: id, isOneOff: true })
          .where(eq(transactionsTable.id, f.charges[4]))
        await f.bank([
          ['2026-10-14', -199],
          ['2026-11-05', -599],
        ])
        await f.recurring.splitMerged(TODAY)
        expect(await f.recurring.list(undefined, TODAY)).toMatchObject([
          {
            name: 'Apple 2,99 €',
            status: 'suggested',
            cadence: 'monthly',
            nextExpectedDate: '2027-01-21',
          },
          { id, status: 'confirmed', renewalDate: '2027-12-16' },
        ])
      })
    })

    it('drops the expected charges at the other price, never one with a note', async () => {
      await withFixture(async (f) => {
        const id = await f.merged()
        const [{ accountId }] = await f.tx
          .select({ accountId: recurringItemsTable.accountId })
          .from(recurringItemsTable)
        const expected = (on: string, note: string | null) => ({
          accountId,
          bookingDate: on,
          amountCents: -9_900,
          rawLabel: 'Apple',
          kind: 'expense' as const,
          manual: true,
          note,
          dedupeHash: manualDedupeHash(),
          expectedRecurringItemId: id,
          expectedOn: on,
        })
        await f.tx
          .insert(transactionsTable)
          .values([
            expected('2026-12-29', null),
            expected('2026-12-30', 'Gardée'),
          ])
        await f.recurring.splitMerged(TODAY)
        const left = await f.tx
          .select({ on: transactionsTable.expectedOn })
          .from(transactionsTable)
          .where(eq(transactionsTable.expectedRecurringItemId, id))
        expect(left).toEqual([{ on: '2026-12-30' }])
      })
    })

    it('leaves an item added by hand under the name alone', async () => {
      await withFixture(async (f) => {
        const id = await f.merged({
          awaitingBankRow: true,
          startsOn: '2027-01-04',
          amountCents: 999,
        })
        await f.recurring.splitMerged(TODAY)
        const [item] = await f.tx
          .select({ merchantKey: recurringItemsTable.merchantKey })
          .from(recurringItemsTable)
          .where(eq(recurringItemsTable.id, id))
        expect(item.merchantKey).toBe('APPLE')
      })
    })
  },
)
