import { and, eq, inArray } from 'drizzle-orm'
import type { DatabaseTransaction } from '#/database/database.service'
import {
  documentsTable,
  envelopeLinePaymentsTable,
  envelopeMovementsTable,
  receivablesTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { type Absorbed, absorbedEntry, moveAbsorbed } from '#/recurring'
import type { MergeRow, Sides } from './compare'
import type { MergeSide } from './transaction-merge.dto'

type Tx = DatabaseTransaction
/** Every side decided: no conflict left without a choice. */
export type Decided = Record<keyof Sides, MergeSide>

/**
 * What the side not kept holds goes first, so only the kept value is left
 * to move (or to stay). A share with a repayment is never on that side
 * (`sidesOf`); the database refuses it otherwise.
 */
async function dropLosers(
  tx: Tx,
  { expected, bank }: { expected: MergeRow; bank: MergeRow },
  sides: Decided,
): Promise<void> {
  const loser = (field: keyof Decided) =>
    sides[field] === 'expected' ? bank.id : expected.id
  await tx
    .delete(receivablesTable)
    .where(eq(receivablesTable.transactionId, loser('shares')))
  await tx
    .delete(transactionSplitsTable)
    .where(eq(transactionSplitsTable.transactionId, loser('category')))
  const envelope = loser('envelope')
  await tx
    .delete(envelopeMovementsTable)
    .where(eq(envelopeMovementsTable.transactionId, envelope))
  await tx
    .delete(envelopeLinePaymentsTable)
    .where(eq(envelopeLinePaymentsTable.transactionId, envelope))
  // Unlinked, never deleted: it stays in the vault.
  await tx
    .update(documentsTable)
    .set({ transactionId: null })
    .where(eq(documentsTable.transactionId, loser('receipt')))
}

/**
 * Merges the expected charge into its bank row, in `tx`: the row keeps its
 * amount, day and label, takes the values kept, then what hangs on the
 * charge as at import (`moveAbsorbed`), and the charge goes. Its occurrence
 * stays dealt with (`expected_through`), so it is never created again.
 */
export async function writeMerge(
  tx: Tx,
  rows: { expected: MergeRow; bank: MergeRow; absorbed: Absorbed },
  sides: Decided,
): Promise<void> {
  const { expected, bank, absorbed } = rows
  await dropLosers(tx, rows, sides)
  const t = transactionsTable
  await tx
    .update(t)
    .set({
      absorbedManual: absorbedEntry(absorbed),
      isOneOff: expected.isOneOff || bank.isOneOff,
      ...(sides.note === 'expected' ? { note: expected.note } : {}),
      ...(sides.category === 'expected'
        ? {
            categoryId: expected.categoryId,
            kind: expected.kind,
            ruleId: null,
            autoFiled: false,
            needsReview: expected.categoryId === null,
          }
        : {}),
    })
    .where(eq(t.id, bank.id))
  await moveAbsorbed(tx, absorbed, bank)
  await tx.delete(t).where(and(eq(t.id, expected.id), eq(t.manual, true)))
}

/** Locks both rows, in a stable order. */
export async function lockRows(tx: Tx, ids: string[]): Promise<void> {
  const t = transactionsTable
  await tx
    .select({ id: t.id })
    .from(t)
    .where(inArray(t.id, ids))
    .orderBy(t.id)
    .for('update')
}
