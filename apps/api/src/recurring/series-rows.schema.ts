import { index, pgTable, unique, uuid } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'
import { transactionsTable } from '#/transactions/transactions.schema'
import { recurringItemsTable } from './recurring.schema'

/**
 * The recurring item each transaction's bank label names (#1376): ids
 * only, kept by a request of the user that holds their key
 * (`recurring/series-rows.ts`), so that a job tells a series' rows without
 * reading a label (#749). A copy of what the labels say, never a source:
 * with the key, a series is always read from its labels. A row of its
 * item's own account only (trigger); the item or the row deleted, it goes.
 */
export const seriesRowsTable = pgTable(
  'series_rows',
  {
    ...coreColumns,
    userId: ownerColumn(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactionsTable.id, { onDelete: 'cascade' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => recurringItemsTable.id, { onDelete: 'cascade' }),
  },
  (t) => [
    unique('series_rows_once').on(t.userId, t.transactionId),
    index().on(t.transactionId),
    index().on(t.itemId),
  ],
)
