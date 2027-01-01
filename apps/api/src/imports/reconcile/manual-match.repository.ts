import { and, asc, between, eq } from 'drizzle-orm'
import { normalizeLabel } from '#/common/labels/label'
import {
  type CaptureSource,
  type DeclinedDoubt,
  categoriesTable,
  recurringItemsTable,
  transactionsTable,
} from '#/database/schema'
import type { TransactionKind } from '#/database/schema/domain-enums'
import type { DedupeExecutor } from '#/imports/dedupe/dedupe.repository'
import {
  type CaptureLink,
  type ManualExpense,
  manualLookupRange,
} from './manual-match'

/** A manual expense with what its bank row takes over from it. */
export interface StoredManualExpense extends ManualExpense {
  categoryId: string | null
  categoryName: string | null
  kind: TransactionKind
  note: string | null
  isOneOff: boolean
  /** The owner said himself who pays it (#1879). */
  sharingByHand: boolean
  counterpartAccountId: string | null
  /** A payment captured on the phone (#1017), as it was captured. */
  captured: CapturedFields | null
}

/** What a captured payment gets back when an undone import restores it. */
export interface CapturedFields {
  source: CaptureSource
  card: string | null
  toConfirm: boolean
  /** A foreign amount as typed (`-18.990`) and its currency. */
  foreignAmount: string | null
  foreignCurrency: string | null
  /** Maybe declined, or kept by the owner (#1865). */
  doubt: DeclinedDoubt | null
}

const t = transactionsTable

/** What a manual transaction is read with, for matching and absorbing. */
const MANUAL_FIELDS = {
  id: t.id,
  bookingDate: t.bookingDate,
  amountCents: t.amountCents,
  rawLabel: t.rawLabel,
  categoryId: t.categoryId,
  categoryName: categoriesTable.name,
  kind: t.kind,
  note: t.note,
  isOneOff: t.isOneOff,
  sharingByHand: t.sharingByHand,
  counterpartAccountId: t.counterpartAccountId,
  expectedOn: t.expectedOn,
  expectedItemId: recurringItemsTable.id,
  expectedMerchantKey: recurringItemsTable.merchantKey,
  expectedName: recurringItemsTable.name,
  expectedByAmount: recurringItemsTable.awaitingBankRow,
  captureSource: t.captureSource,
  captureCard: t.captureCard,
  toConfirm: t.toConfirm,
  capturedAmount: t.capturedAmount,
  capturedCurrency: t.capturedCurrency,
  declinedDoubt: t.declinedDoubt,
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
  const { from, to } = manualLookupRange(periodStart, periodEnd)
  const query = executor
    .select(MANUAL_FIELDS)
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
      captureSource,
      captureCard,
      toConfirm,
      capturedAmount,
      capturedCurrency,
      declinedDoubt,
      ...row
    }) => ({
      ...row,
      ...capturedOf(row, {
        source: captureSource,
        card: captureCard,
        toConfirm,
        foreignAmount: capturedAmount,
        foreignCurrency: capturedCurrency,
        doubt: declinedDoubt,
      }),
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

/** A captured row's match key (#1019) and what an undo gives back. */
function capturedOf(
  row: { rawLabel: string; amountCents: number },
  fields: Omit<CapturedFields, 'source'> & { source: CaptureSource | null },
): { capture: CaptureLink | null; captured: CapturedFields | null } {
  const { source } = fields
  if (source === null) return { capture: null, captured: null }
  const foreign = fields.foreignAmount
  return {
    capture: {
      merchantKey: normalizeLabel(row.rawLabel, row.amountCents).merchantKey,
      foreignSign: foreign === null ? null : foreign.startsWith('-') ? -1 : 1,
      doubted: fields.doubt !== null && fields.doubt !== 'kept',
    },
    captured: { ...fields, source },
  }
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
