import { and, asc, eq, isNotNull } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { CategorizationRulesService } from '#/categories/categorization-rules.service'
import { addMonths } from '#/common/calendar'
import type * as schema from '#/database/schema'
import {
  accountsTable,
  categoriesTable,
  categorizationRulesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import { asSpecOwner } from '#/database/testing/spec-owner'
import { ImportsService } from '#/imports/imports.service'
import { ImportProfilesService } from '#/imports/profiles/import-profiles.service'
import {
  type CicRow,
  cicCsv,
  withBalances,
} from '#/imports/testing/cic-csv-fixture'
import { recurringShareHooks } from '#/owed'
import { RecurringService } from '#/recurring/recurring.service'
import { bankRows } from '#/transactions/testing/bank-rows'

/**
 * A confirmed monthly subscription on the migrated test database, for the
 * specs of its expected charges. Synthetic data only; always rolled back.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

const ROLLBACK = Symbol('rollback')
export const LABEL = 'PRLV SEPA STREAMFAKE ABONNEMENT'
/** The charge day of the subscription. */
export const DAY = '2026-12-05'

export interface Fixture {
  tx: Tx
  recurring: RecurringService
  imports: ImportsService
  accountId: string
  itemId: string
  category: string
  /** The expected charges of the account. */
  expected: () => Promise<(typeof transactionsTable.$inferSelect)[]>
  /** Previews `rows` of December; returns the pending import. */
  preview: (
    rows: Omit<CicRow, 'balanceCents'>[],
  ) => ReturnType<ImportsService['preview']>
}

/** Runs `fn` with the subscription, in a transaction rolled back. */
export async function withSubscription(
  db: Db,
  fn: (f: Fixture) => Promise<void>,
): Promise<void> {
  await db
    .transaction(async (tx) => {
      await asSpecOwner(tx)
      await tx.delete(categorizationRulesTable)
      await tx.delete(recurringItemsTable)
      const [account] = await tx
        .insert(accountsTable)
        .values({ name: 'Test checking', type: 'checking' })
        .returning()
      const [category] = await tx
        .insert(categoriesTable)
        .values({
          slug: 'expected_test_streaming',
          name: 'Streaming test',
          kind: 'expense',
        })
        .returning()
      // Five monthly charges up to November 5.
      await tx.insert(transactionsTable).values(
        await bankRows(
          tx,
          Array.from({ length: 5 }, (_, i) => ({
            accountId: account.id,
            bookingDate: addMonths('2026-11-05', i - 4),
            amountCents: -1_099,
            rawLabel: LABEL,
            kind: 'expense' as const,
            categoryId: category.id,
            dedupeHash: `expected-spec-${i}`,
          })),
        ),
      )
      const database = { db: tx } as never
      const recurring = new RecurringService(database, recurringShareHooks)
      await recurring.detect('2026-11-06')
      const [item] = await recurring.list('suggested', '2026-11-06')
      // Confirmed before its day: nothing to create yet.
      await recurring.confirm([item.id], '2026-11-06')
      const imports = new ImportsService(
        database,
        new CategorizationRulesService(database),
        new ImportProfilesService(database),
      )
      await fn({
        tx,
        recurring,
        imports,
        accountId: account.id,
        itemId: item.id,
        category: category.id,
        expected: () =>
          tx
            .select()
            .from(transactionsTable)
            .where(
              and(
                eq(transactionsTable.accountId, account.id),
                isNotNull(transactionsTable.expectedRecurringItemId),
              ),
            )
            .orderBy(asc(transactionsTable.bookingDate)),
        preview: (rows) =>
          imports.preview({
            accountId: account.id,
            fileName: 'export.csv',
            buffer: cicCsv(withBalances(10_000, rows)),
          }),
      })
      throw ROLLBACK
    })
    .catch((error: unknown) => {
      if (error !== ROLLBACK) throw error
    })
}
