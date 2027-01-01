import { eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { settleSharing } from './category-share-release'
import { reattachFuel } from './reattach-fuel'
import {
  documentsTable,
  envelopeLinePaymentsTable,
  envelopeMovementsTable,
  receivableAdvancesTable,
  receivablePaymentsTable,
  receivablesTable,
  transactionSplitsTable,
} from '#/database/schema'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]

/**
 * A hand-entered row's split and what hangs on it (`reattach`) move to the
 * bank row that replaces it: at import, when the row joins a subscription's
 * series (#938), or merged by hand. The split moves at the same amount only
 * (its parts sum to it); billed at another price (#661) it is lost. The
 * shares of a shared category settle first (`settleSharing`, #1879).
 */
export async function moveToBankRow(
  tx: Db | Tx,
  manual: { id: string; amountCents: number },
  bank: { id: string; amountCents: number },
): Promise<void> {
  await settleSharing(tx, manual.id, bank.id)
  if (manual.amountCents === bank.amountCents) {
    await tx
      .update(transactionSplitsTable)
      .set({ transactionId: bank.id })
      .where(eq(transactionSplitsTable.transactionId, manual.id))
  }
  await reattach(tx, manual.id, bank.id)
}

/**
 * Moves what hangs on a transaction to the row that replaces it (a manual
 * expense reconciled with its bank row, an import undone): what is owed on
 * it and the repayments linked to it (#359) or paid ahead with it (#1038),
 * what an envelope paid of it or carried with it (ADR 0008), the estimate
 * line it paid (#940), a fuel fill's car and odometer (#1915, several rows
 * at once: `reattachFuel` first) and its receipt (#889), unless the row has
 * its own (one per operation). Splits move by their own rule.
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
  await reattachFuel(tx, [{ fromId, toId }])
  const [own] = await tx
    .select({ id: documentsTable.id })
    .from(documentsTable)
    .where(eq(documentsTable.transactionId, toId))
  if (own) return
  await tx
    .update(documentsTable)
    .set({ transactionId: toId })
    .where(eq(documentsTable.transactionId, fromId))
}
