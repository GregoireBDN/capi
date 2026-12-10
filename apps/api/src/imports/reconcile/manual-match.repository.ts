import { and, asc, between, eq } from 'drizzle-orm'
import {
  categoriesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import type { TransactionKind } from '#/database/schema/domain-enums'
import type { DedupeExecutor } from '#/imports/dedupe/dedupe.repository'
import { type ManualExpense, manualLookupRange } from './manual-match'

/** A manual expense with what its bank row takes over from it. */
export interface StoredManualExpense extends ManualExpense {
  categoryId: string | null
  categoryName: string | null
  kind: TransactionKind
  note: string | null
  isOneOff: boolean
  counterpartAccountId: string | null
}

/**
 * Manual expenses of `accountId` around `periodStart`–`periodEnd` (padded by
 * the match tolerance). `lock` takes row locks, for the commit: an expense
 * edited or deleted meanwhile waits for it.
 */
export async function loadManualExpenses(
  executor: DedupeExecutor,
  accountId: string,
  periodStart: string,
  periodEnd: string,
  { lock = false }: { lock?: boolean } = {},
): Promise<StoredManualExpense[]> {
  const t = transactionsTable
  const { from, to } = manualLookupRange(periodStart, periodEnd)
  const query = executor
    .select({
      id: t.id,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      rawLabel: t.rawLabel,
      categoryId: t.categoryId,
      categoryName: categoriesTable.name,
      kind: t.kind,
      note: t.note,
      isOneOff: t.isOneOff,
      counterpartAccountId: t.counterpartAccountId,
      expectedOn: t.expectedOn,
      expectedItemId: recurringItemsTable.id,
      expectedMerchantKey: recurringItemsTable.merchantKey,
      expectedName: recurringItemsTable.name,
      expectedByAmount: recurringItemsTable.awaitingBankRow,
    })
    .from(t)
    .leftJoin(categoriesTable, eq(categoriesTable.id, t.categoryId))
    .leftJoin(
      recurringItemsTable,
      eq(recurringItemsTable.id, t.expectedRecurringItemId),
    )
    .where(
      and(
        eq(t.accountId, accountId),
        eq(t.manual, true),
        between(t.bookingDate, from, to),
      ),
    )
    .orderBy(asc(t.bookingDate), asc(t.id))
  const rows = await (lock ? query.for('update', { of: t }) : query)
  return rows.map(
    ({
      expectedOn,
      expectedItemId,
      expectedMerchantKey,
      expectedName,
      expectedByAmount,
      ...row
    }) => ({
      ...row,
      expected:
        expectedItemId !== null &&
        expectedOn !== null &&
        expectedMerchantKey !== null
          ? {
              recurringItemId: expectedItemId,
              on: expectedOn,
              merchantKey: expectedMerchantKey,
              name: expectedName ?? '',
              byAmount: expectedByAmount ?? false,
            }
          : null,
    }),
  )
}

/**
 * Note the bank row keeps from the manual expense it replaces: its note, or
 * else the label typed when it was noted (a label left empty defaults to the
 * category name, which says nothing more).
 */
export function noteFromManual(
  manual: Pick<StoredManualExpense, 'note' | 'rawLabel' | 'categoryName'>,
): string | null {
  if (manual.note) return manual.note
  const label = manual.rawLabel.trim()
  return label === '' || label === manual.categoryName ? null : label
}
