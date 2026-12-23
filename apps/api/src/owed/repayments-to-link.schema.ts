import { pgTable, unique, uuid } from 'drizzle-orm/pg-core'
import { coreColumns } from '#/database/schema/core.schema'
import { ownerColumn } from '#/database/schema/owner'
import { transactionsTable } from '#/transactions/transactions.schema'

/**
 * The transfers « À faire » last listed as repayments to link (#1374): their
 * ids only, kept by a request of the user that holds their key, so that the
 * reminder's job counts them without reading a bank label or a contact's
 * words (#749). A copy of a computed list, never a source: the next reading
 * of « À faire » replaces it.
 */
export const repaymentsToLinkTable = pgTable(
  'repayments_to_link',
  {
    ...coreColumns,
    userId: ownerColumn(),
    transactionId: uuid('transaction_id')
      .notNull()
      .references(() => transactionsTable.id, { onDelete: 'cascade' }),
  },
  (t) => [unique('repayments_to_link_once').on(t.userId, t.transactionId)],
)
