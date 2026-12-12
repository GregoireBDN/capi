import { eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  envelopeLinePaymentsTable,
  envelopeMovementsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
} from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * Moves what hangs on a transaction to the row that replaces it (a manual
 * expense reconciled with its bank row, an import undone): what is owed on
 * it and the repayments linked to it (#359) or paid ahead with it (#1038), what an envelope paid of it or
 * carried with it (ADR 0008), and the estimate line it paid (#940). Splits
 * move by their own rule.
 */
export async function reattach(tx: Db | Tx, fromId: string, toId: string) {
  await tx
    .update(receivablesTable)
    .set({ transactionId: toId })
    .where(eq(receivablesTable.transactionId, fromId))
  await tx
    .update(receivablePaymentsTable)
    .set({ transactionId: toId })
    .where(eq(receivablePaymentsTable.transactionId, fromId))
  await tx
    .update(receivableAdvancesTable)
    .set({ transactionId: toId })
    .where(eq(receivableAdvancesTable.transactionId, fromId))
  await tx
    .update(envelopeMovementsTable)
    .set({ transactionId: toId })
    .where(eq(envelopeMovementsTable.transactionId, fromId))
  await tx
    .update(envelopeLinePaymentsTable)
    .set({ transactionId: toId })
    .where(eq(envelopeLinePaymentsTable.transactionId, fromId))
}
