import { reattach } from '#/database/reattach'
import { reattachFuel } from '#/database/reattach-fuel'
import { releaseCategoryShares } from '#/database/category-share-release'
import {
  and,
  between,
  eq,
  inArray,
  isNotNull,
  type SQL,
  sql,
} from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import {
  type AbsorbedManual,
  type InsertTransaction,
  type SelectImport,
  type SelectTransaction,
  recurringItemsTable,
  transactionSplitsTable,
  transactionsTable,
} from '#/database/schema'
import { manualDedupeHash, TRANSFER_MATCH_TOLERANCE_DAYS } from '#/transactions'

/**
 * What undoing a committed import costs the owner (#371, ADR 0005 R5).
 * Deleting an import deletes the rows it wrote with everything done on them
 * by hand, and re-importing the file brings back the bank rows, not the
 * edits: the confirmation says how many rows that is. The manual
 * transactions the rows absorbed on reconciliation are not lost: they are
 * put back as manual transactions.
 */

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

const t = transactionsTable

export interface UndoImpact {
  /** Rows edited by hand, absorbed rows left out (they are put back). */
  editedCount: number
  /** Manual transactions absorbed by reconciliation, put back on undo. */
  absorbedManualCount: number
}

/**
 * A row edited by hand: something on it that re-importing the file would
 * not give back.
 *
 * - filed by hand (a category from no rule nor Capi's list: chosen in the
 *   preview or later), a kind changed without a category, the one-off flag. Left out
 *   of a spreadsheet history import, whose rows come with the sheet's own
 *   category and flag (`byHand` false);
 * - a note, a split, a correction of the amount or the date, a prepaid
 *   subscription link, a share (but for those its category makes, #1879)
 *   or a repayment linked to it (#359);
 * - a transfer link that neither the row's rule nor matching would set
 *   again: no rule with that destination, and no other side (the opposite
 *   amount on that account, linked back, at most
 *   `TRANSFER_MATCH_TOLERANCE_DAYS` days apart).
 */
function editedByHand(byHand: boolean): SQL {
  const filedByHand = byHand
    ? sql`(${t.categoryId} is not null and ${t.ruleId} is null and not ${t.autoFiled})
        or (${t.categoryId} is null and ${t.kind} <> (case when ${t.bankAmountCents} > 0 then 'income' else 'expense' end)::transaction_kind)
        or ${t.isOneOff}
        or ${t.sharingByHand}
        or `
    : sql``
  return sql`(${filedByHand}${t.note} is not null
    or exists (select 1 from transaction_splits s where s.transaction_id = ${t.id})
    or exists (select 1 from receivables r where r.transaction_id = ${t.id} and r.category_share_id is null)
    or exists (select 1 from receivable_payments p where p.transaction_id = ${t.id})
    or ${t.originalAmountCents} is not null
    or ${t.originalBookingDate} is not null
    or ${t.prepaidItemId} is not null
    or (${t.counterpartAccountId} is not null
      and not exists (
        select 1 from categorization_rules r
        where r.id = ${t.ruleId} and r.counterpart_account_id = ${t.counterpartAccountId}
      )
      and not exists (
        select 1 from transactions m
        where m.account_id = ${t.counterpartAccountId}
          and m.counterpart_account_id = ${t.accountId}
          and m.kind = 'transfer'
          and m.amount_cents = -${t.amountCents}
          and abs(m.booking_date - ${t.bookingDate}) <= ${TRANSFER_MATCH_TOLERANCE_DAYS}
      )))`
}

/** What undoing the import `importId` deletes and puts back. */
export async function undoImpact(
  executor: Executor,
  importId: string,
  source: string,
): Promise<UndoImpact> {
  const [row] = await executor
    .select({
      editedCount:
        sql<number>`count(*) filter (where ${t.absorbedManual} is null and ${editedByHand(source !== 'spreadsheet')})`.mapWith(
          Number,
        ),
      absorbedManualCount:
        sql<number>`count(*) filter (where ${t.absorbedManual} is not null)`.mapWith(
          Number,
        ),
    })
    .from(t)
    .where(eq(t.importId, importId))
  return row ?? { editedCount: 0, absorbedManualCount: 0 }
}

type AbsorbingRow = Pick<
  SelectTransaction,
  | 'accountId'
  | 'bookingDate'
  | 'amountCents'
  | 'kind'
  | 'categoryId'
  | 'needsReview'
  | 'isOneOff'
  | 'sharingByHand'
  | 'note'
  | 'counterpartAccountId'
  | 'prepaidItemId'
  | 'originalBookingDate'
> & { absorbedManual: AbsorbedManual }

/**
 * The manual transaction a bank row absorbed, as the owner left it: its own
 * day and typed label, and the row's current category, kind, flags, link
 * and amount (all carried over at reconciliation, and maybe edited since).
 * The day is the bank's only when the owner corrected the row's date. The
 * note the row got from the typed label (`noteFromManual`) goes back to
 * being the label; a note written since stays.
 */
export function restoredManual(
  row: AbsorbingRow,
  itemExists = false,
): InsertTransaction {
  const absorbed = row.absorbedManual
  const capture = absorbed.capture
  const labelAsNote =
    absorbed.note === null && row.note === absorbed.rawLabel.trim()
  return {
    accountId: row.accountId,
    importId: null,
    bookingDate:
      row.originalBookingDate !== null ? row.bookingDate : absorbed.bookingDate,
    // An expected charge billed at another price (#661), or a capture of
    // another amount (#1019), gets its own back.
    amountCents: ownAmount(row) ?? row.amountCents,
    rawLabel: absorbed.rawLabel,
    kind: row.kind,
    categoryId: row.categoryId,
    ruleId: null,
    needsReview: row.needsReview,
    isOneOff: row.isOneOff,
    sharingByHand: row.sharingByHand,
    note: labelAsNote ? null : row.note,
    counterpartAccountId: row.counterpartAccountId,
    prepaidItemId: row.prepaidItemId,
    manual: true,
    dedupeHash: manualDedupeHash(),
    // Captured on the phone (#1017): as it was captured.
    ...(capture
      ? {
          captureSource: capture.source,
          captureCard: capture.card,
          toConfirm: capture.toConfirm,
          capturedAmount: capture.foreignAmount,
          capturedCurrency: capture.foreignCurrency,
          declinedDoubt: capture.doubt ?? null,
        }
      : {}),
    // Still the expected charge of its subscription (#661), when it exists.
    ...(absorbed.expected && itemExists
      ? {
          expectedRecurringItemId: absorbed.expected.recurringItemId,
          expectedOn: absorbed.expected.on,
        }
      : {}),
  }
}

/**
 * The amount the absorbed entry had when it differed from the bank's: an
 * expected charge's (#661) or a captured payment's (#1019). Undefined when
 * it was the same, so the row's current amount (maybe corrected) stands.
 */
function ownAmount(
  row: Pick<AbsorbingRow, 'amountCents' | 'absorbedManual'>,
): number | undefined {
  const { expected, capture } = row.absorbedManual
  if (capture?.amountCents !== undefined) return capture.amountCents
  if (expected && expected.amountCents !== row.amountCents) {
    return expected.amountCents
  }
  return undefined
}

/**
 * Puts back, as manual transactions, the ones the rows of `importId`
 * absorbed, each with the split of its row, what is owed or repaid on it
 * (#359) and its envelope movements (ADR 0008), moved to the row on
 * reconciliation. Run before the rows are
 * deleted. Returns how many were put back.
 */
export async function restoreAbsorbedManual(
  tx: Tx,
  importId: string,
): Promise<number> {
  const rows = await tx
    .select({
      id: t.id,
      accountId: t.accountId,
      bookingDate: t.bookingDate,
      amountCents: t.amountCents,
      kind: t.kind,
      categoryId: t.categoryId,
      needsReview: t.needsReview,
      isOneOff: t.isOneOff,
      sharingByHand: t.sharingByHand,
      note: t.note,
      counterpartAccountId: t.counterpartAccountId,
      prepaidItemId: t.prepaidItemId,
      originalBookingDate: t.originalBookingDate,
      absorbedManual: t.absorbedManual,
    })
    .from(t)
    .where(and(eq(t.importId, importId), isNotNull(t.absorbedManual)))
  const itemIds = [
    ...new Set(
      rows.flatMap((row) =>
        row.absorbedManual?.expected
          ? [row.absorbedManual.expected.recurringItemId]
          : [],
      ),
    ),
  ]
  const items = new Set(
    itemIds.length === 0
      ? []
      : (
          await tx
            .select({ id: recurringItemsTable.id })
            .from(recurringItemsTable)
            .where(inArray(recurringItemsTable.id, itemIds))
        ).map((item) => item.id),
  )
  const restoring: { fromId: string; toId: string; sameAmount: boolean }[] = []
  for (const { id, absorbedManual, ...row } of rows) {
    const expected = absorbedManual!.expected
    const [restored] = await tx
      .insert(t)
      .values(
        restoredManual(
          { ...row, absorbedManual: absorbedManual! },
          !!expected && items.has(expected.recurringItemId),
        ),
      )
      .returning({ id: t.id })
    restoring.push({
      fromId: id,
      toId: restored.id,
      sameAmount:
        ownAmount({ ...row, absorbedManual: absorbedManual! }) === undefined,
    })
  }
  // Together, before each row's own moves: see `reattachFuel`.
  await reattachFuel(tx, restoring)
  for (const { fromId, toId, sameAmount } of restoring) {
    // A split moved with the same amount only (#661, #1019).
    if (sameAmount) {
      await tx
        .update(transactionSplitsTable)
        .set({ transactionId: toId })
        .where(eq(transactionSplitsTable.transactionId, fromId))
    }
    await releaseCategoryShares(tx, [fromId], { unlessLike: toId })
    // What hangs on it follows (owed, envelopes, estimate lines).
    await reattach(tx, fromId, toId)
  }
  return rows.length
}

/**
 * What undoing the import puts back, before its rows are deleted: the
 * manual transactions they absorbed (how many), and no question left by it.
 */
export async function putBack(
  tx: Tx,
  record: Pick<SelectImport, 'id' | 'accountId' | 'periodStart' | 'periodEnd'>,
): Promise<number> {
  const restored = await restoreAbsorbedManual(tx, record.id)
  await forgetAbsences(tx, record)
  return restored
}

/**
 * Without the statement, nothing says any more that a captured payment of
 * its days is absent from the bank (#1865): the question goes with it, and
 * comes back with the next statement. An answer given stays.
 */
async function forgetAbsences(
  tx: Tx,
  record: Pick<SelectImport, 'accountId' | 'periodStart' | 'periodEnd'>,
): Promise<void> {
  const { accountId, periodStart, periodEnd } = record
  if (!periodStart || !periodEnd) return
  await tx
    .update(t)
    .set({ declinedDoubt: null })
    .where(
      and(
        eq(t.accountId, accountId),
        eq(t.declinedDoubt, 'not_at_bank'),
        between(t.bookingDate, periodStart, periodEnd),
      ),
    )
}
