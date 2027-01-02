import type { RuleSet } from '#/categories'
import type { ImportSource } from '#/database/schema/domain-enums'
import { defaultKind, fileTransaction } from '#/categories'
import { checkContinuity } from '#/imports/dedupe/continuity'
import {
  classifyRows,
  computeDedupeHashes,
  type ExistingTransaction,
} from '#/imports/dedupe/dedupe'
import { normalizeLabel } from '#/common/labels/label'
import { seriesMerchantKey } from '#/common/labels/series-key'
import type { ParsedRow } from '#/imports/parsers/parsed-row'
import {
  type MatchReason,
  maybeDeclined,
  missingExpected,
  presentExpected,
  reconcileManualExpenses,
  unmatchedInPeriod,
} from '#/imports/reconcile/manual-match'
import type { StoredManualExpense } from '#/imports/reconcile/manual-match.repository'
import type {
  ExistingTransactionSummary,
  ImportPreviewData,
  ManualExpenseSummary,
  PreviewCounts,
  PreviewRow,
} from './preview.types'
import { PREVIEW_VERSION } from './preview.types'

/** The lines of an import, the days they cover and where they come from. */
export interface ImportLines {
  rows: ParsedRow[]
  issues: ImportPreviewData['issues']
  /** The days the rows cover, when known; by default from first to last. */
  period?: ImportPeriod
  /** A bank read and a file match by day and amount first (#1521). */
  source?: ImportSource
}

export interface BuildPreviewInput extends ImportLines {
  accountId: string
  /** Transactions of the account around the file's dates (`loadExistingForRange`). */
  existing: ExistingTransaction[]
  /** Balance the file continues from (`loadPreviousBalance`). */
  previousBalanceCents: number | null
  ruleSet: RuleSet
  /** Expenses noted by hand around the file's dates (`loadManualExpenses`). */
  manual?: StoredManualExpense[]
  /** The user's dedupe key once their labels are under it (#747, `currentDedupeKey`). */
  dedupeKey?: Buffer | null
}

/** A row with the key of its recurring series (#773), as the commit reads it. */
function matchable(row: ParsedRow) {
  return {
    ...row,
    merchantKey: seriesMerchantKey(row.rawLabel, row.amountCents),
  }
}

/**
 * Classifies and categorizes parsed rows. Pure: no I/O, no logging (the
 * result holds labels and amounts).
 *
 * For every row, in file order: normalize the label → dedupe hash (occurrence
 * index among identical rows of the file) → classify against the existing
 * transactions (`new` / `duplicate` / `conflict`) → categorize with the
 * ordered rules, then Capi's list of known names (no match: `needsReview` with `defaultKind`). A `new` row
 * that matches an expense noted by hand (`matchManualExpenses`) takes its
 * category instead. The running balances are checked against each other and
 * the previous balance.
 */
export function buildPreview(input: BuildPreviewInput): {
  preview: ImportPreviewData
  counts: PreviewCounts
} {
  const { accountId, rows, existing, ruleSet } = input
  const normalized = rows.map((row) =>
    normalizeLabel(row.rawLabel, row.amountCents),
  )
  const hashes = computeDedupeHashes(rows, input.dedupeKey ?? null)
  const statuses = classifyRows(
    rows.map((row, i) => ({ ...row, merchantKey: normalized[i].merchantKey })),
    hashes,
    existing,
    { source: input.source },
  )
  const existingById = new Map(existing.map((tx) => [tx.id, tx]))
  const manual = input.manual ?? []
  const manualById = new Map(manual.map((m) => [m.id, m]))
  const fresh = rows.map((row, i) =>
    statuses[i].status === 'new' ? matchable(row) : null,
  )
  const matches = reconcileManualExpenses(fresh, manual)

  const previewRows = rows.map((row, i): PreviewRow => {
    const status = statuses[i]
    const { merchant, ...ruled } = ruleChoice(accountId, row, ruleSet)
    const existingTx =
      status.status === 'new' ? undefined : existingById.get(status.existingId)
    const matched = matches[i] && manualById.get(matches[i].id)
    const categorized = matched
      ? {
          categoryId: matched.categoryId,
          ruleId: null,
          autoFiled: false,
          kind: matched.kind,
          needsReview: matched.categoryId === null,
        }
      : ruled
    return {
      index: i,
      ...toParsedRow(row),
      merchant,
      dedupeHash: hashes[i],
      status: status.status,
      conflictReason: status.status === 'conflict' ? status.reason : null,
      existing: existingTx ? summarize(existingTx) : null,
      ...categorized,
      manualMatch: matched
        ? summarizeManual(matched, matches[i]!.reason)
        : null,
    }
  })
  const { periodStart, periodEnd } = input.period ?? periodOf(rows)
  const matchedIds = new Set(matches.flatMap((m) => (m ? [m.id] : [])))
  const found = presentExpected(rows.map(matchable), manual)
  for (const id of matchedIds) found.add(id)

  return {
    preview: {
      version: PREVIEW_VERSION,
      previousBalanceCents: input.previousBalanceCents,
      continuity: checkContinuity(rows, input.previousBalanceCents),
      issues: input.issues,
      rows: previewRows,
      unmatchedManual:
        periodStart && periodEnd
          ? unmatchedInPeriod(manual, matchedIds, periodStart, periodEnd).map(
              summarizeUnmatched,
            )
          : [],
      missingExpected:
        periodStart && periodEnd
          ? missingExpected(manual, found, periodStart, periodEnd).map((m) =>
              summarizeManual(m),
            )
          : [],
    },
    counts: countRows(previewRows, input.issues.length),
  }
}

/** What the rules, then Capi's list, propose for a row, and its merchant. */
export function ruleChoice(
  accountId: string,
  row: Pick<ParsedRow, 'rawLabel' | 'amountCents' | 'ownMove'>,
  ruleSet: RuleSet,
): Pick<
  PreviewRow,
  'merchant' | 'categoryId' | 'ruleId' | 'autoFiled' | 'kind' | 'needsReview'
> {
  const merchant = normalizeLabel(row.rawLabel, row.amountCents).merchant
  const match = fileTransaction(
    {
      accountId,
      rawLabel: row.rawLabel,
      merchant,
      amountCents: row.amountCents,
    },
    ruleSet,
  )
  return {
    merchant: match ? match.merchant : merchant,
    categoryId: match?.categoryId ?? null,
    ruleId: match?.ruleId ?? null,
    autoFiled: match?.autoFiled ?? false,
    kind:
      match?.kind ?? (row.ownMove ? 'transfer' : defaultKind(row.amountCents)),
    needsReview: match === null,
  }
}

export function countRows(rows: PreviewRow[], issues: number): PreviewCounts {
  const counts: PreviewCounts = {
    rows: rows.length,
    new: 0,
    duplicates: 0,
    conflicts: 0,
    issues,
  }
  for (const row of rows) {
    if (row.status === 'new') counts.new++
    else if (row.status === 'duplicate') counts.duplicates++
    else counts.conflicts++
  }
  return counts
}

/** The days an import covers; nulls when it has no rows to tell. */
export interface ImportPeriod {
  periodStart: string | null
  periodEnd: string | null
}

/** First and last booking dates of the rows, or nulls when there are none. */
export function periodOf(rows: Pick<ParsedRow, 'bookingDate'>[]): ImportPeriod {
  let periodStart: string | null = null
  let periodEnd: string | null = null
  for (const { bookingDate } of rows) {
    if (periodStart === null || bookingDate < periodStart) {
      periodStart = bookingDate
    }
    if (periodEnd === null || bookingDate > periodEnd) periodEnd = bookingDate
  }
  return { periodStart, periodEnd }
}

/** One the file lacks, and whether its card maybe refused it (#1865). */
const summarizeUnmatched = (m: StoredManualExpense) => ({
  ...summarizeManual(m),
  maybeDeclined: maybeDeclined(m),
})

function summarizeManual(
  m: StoredManualExpense,
  reason?: MatchReason,
): ManualExpenseSummary {
  return {
    ...(reason ? { reason } : {}),
    captured: !!m.captured,
    foreign: m.captured?.foreignAmount
      ? {
          amount: m.captured.foreignAmount,
          currency: m.captured.foreignCurrency!,
        }
      : null,
    id: m.id,
    bookingDate: m.bookingDate,
    amountCents: m.amountCents,
    rawLabel: m.rawLabel,
    categoryId: m.categoryId,
    expected: m.expected
      ? {
          recurringItemId: m.expected.recurringItemId,
          name: m.expected.name,
          on: m.expected.on,
        }
      : null,
  }
}

function summarize(tx: ExistingTransaction): ExistingTransactionSummary {
  return {
    id: tx.id,
    bookingDate: tx.bookingDate,
    amountCents: tx.amountCents,
    rawLabel: tx.rawLabel,
  }
}

/** The parsed row a preview row holds, or is built from. */
export function toParsedRow(row: ParsedRow): ParsedRow {
  return {
    lineNumber: row.lineNumber,
    bookingDate: row.bookingDate,
    valueDate: row.valueDate,
    amountCents: row.amountCents,
    balanceAfterCents: row.balanceAfterCents,
    rawLabel: row.rawLabel,
    ...(row.ownMove ? { ownMove: true } : {}),
  }
}
