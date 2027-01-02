import type { TransactionKind } from '#/database/schema/domain-enums'
import type { ContinuityReport } from '#/imports/dedupe/continuity'
import type { ParseIssue } from '#/common/files/parse-issue'
import type { SourceComparison } from '#/imports/comparison/comparison.types'
import type { MatchReason } from '#/imports/reconcile/manual-match'

/**
 * Shape of `imports.preview` (jsonb): everything the commit needs, so the
 * file is not uploaded twice. Holds labels and amounts: never log it.
 */

export type PreviewRowStatus = 'new' | 'duplicate' | 'conflict'

/** The stored transaction an incoming row duplicates or conflicts with. */
export interface ExistingTransactionSummary {
  id: string
  bookingDate: string
  amountCents: number
  rawLabel: string
}

/** An expense noted by hand that an incoming row replaces (#137). */
export interface ManualExpenseSummary {
  id: string
  bookingDate: string
  amountCents: number
  rawLabel: string
  categoryId: string | null
  /**
   * An expected charge (#661): its subscription and occurrence. Its amount
   * is the expected one; the row's is the bank's. Absent before #661.
   */
  expected?: {
    recurringItemId: string
    name: string
    on: string
  } | null
  /**
   * Why the row replaces it (#1019): the same amount, a close amount or a
   * foreign capture of the same merchant, an expected charge. Only on a
   * row's `manualMatch`; absent before #1019 (then the same amount).
   */
  reason?: MatchReason
  /** Captured on the phone (#1017); absent before #1019. */
  captured?: boolean
  /** Maybe declined (#1865), `unmatchedManual` only; absent before it. */
  maybeDeclined?: boolean
  /** Captured in another currency: the amount as typed (`-18.990`). */
  foreign?: { amount: string; currency: string } | null
}

export interface PreviewRow {
  /** 0-based position among the parsed rows, in file order. */
  index: number
  lineNumber: number
  bookingDate: string
  valueDate: string | null
  amountCents: number
  balanceAfterCents: number | null
  rawLabel: string
  merchant: string | null
  dedupeHash: string
  status: PreviewRowStatus
  /** Why the row was flagged as a probable duplicate (no private data). */
  conflictReason: string | null
  existing: ExistingTransactionSummary | null
  /** Proposed by the rules or Capi's list; null when neither knows it. */
  categoryId: string | null
  ruleId: string | null
  /** Proposed by Capi's list (#1567); absent from older previews. */
  autoFiled?: boolean
  kind: TransactionKind
  needsReview: boolean
  /** The file says it is a move to the investments (#1654, `ParsedRow`). */
  ownMove?: boolean
  /**
   * Manual expense this `new` row replaces on commit: the row keeps its
   * category and note. Absent from previews made before #137.
   */
  manualMatch?: ManualExpenseSummary | null
  /**
   * The unreadable line this row was typed in place of, in the preview
   * (#433): its reason and cells. Absent for the rows read from the file.
   */
  fixedFrom?: ParseIssue | null
}

export interface PreviewCounts {
  rows: number
  new: number
  duplicates: number
  conflicts: number
  issues: number
}

export interface ImportPreviewData {
  /** Bump when the shape changes; pending previews of an older shape are discarded. */
  version: 1
  previousBalanceCents: number | null
  continuity: ContinuityReport
  issues: ParseIssue[]
  /**
   * Header columns the file's format does not read (#431), by name; absent
   * from previews made before.
   */
  ignoredColumns?: string[]
  rows: PreviewRow[]
  /**
   * Manual expenses of the period no row replaces: flagged for review on
   * commit (see `unmatchedInPeriod`).
   */
  unmatchedManual?: ManualExpenseSummary[]
  /**
   * Expected charges (#661) of the period no row replaces: the preview asks
   * whether the subscription was cancelled (`expectedDecisions` on commit).
   */
  missingExpected?: ManualExpenseSummary[]
  /**
   * The account beside its new source (#1526); absent when the source did
   * not change, or has no month in common with it.
   */
  comparison?: SourceComparison
  /**
   * A statement PDF: the keyed hash of its account number (#793), learnt by
   * the account on commit. Never the number itself.
   */
  statementNumberHash?: string
}

export const PREVIEW_VERSION = 1
