import type { ParseIssue } from '#/common/files/parse-issue'
import type { TransactionKind } from '#/database/schema'
import type { ProposedRule } from './bootstrap-rules'
import type {
  HistoryBalancesParseResult,
  HistoryTransactionsParseResult,
} from './history-csv.parser'
import type { AccountSpec, ReviewReason, SheetCategoryMapping } from './mapping'

export class HistoryImportError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HistoryImportError'
  }
}

export interface HistoryImportInput {
  transactions: HistoryTransactionsParseResult
  /** Recorded on the `imports` rows. */
  transactionsFile: { name: string; sha256: string }
  balances?: HistoryBalancesParseResult | null
  accountSpecs?: readonly AccountSpec[]
  categoryMappings?: Readonly<Record<string, SheetCategoryMapping>>
  /** Insert probable duplicates too (flagged for review). */
  includeConflicts?: boolean
  /** Save the proposed rules; otherwise they are only returned. */
  createRules?: boolean
  now?: Date
}

export interface AccountImportResult {
  code: string
  accountId: string
  name: string
  created: boolean
  rows: number
  new: number
  duplicate: number
  conflict: number
  inserted: number
  needsReview: number
  importId: string | null
  periodStart: string | null
  periodEnd: string | null
}

export interface ConflictDetail {
  accountCode: string
  lineNumber: number
  existingId: string
  reason: string
  inserted: boolean
}

export interface CategoryMappingCount {
  /** Sheet `Catégorie` slug, null when empty. */
  sheetSlug: string | null
  /** Seeded category slug, null when uncategorized. */
  categorySlug: string | null
  kind: TransactionKind
  count: number
}

export interface SnapshotResult {
  inserted: number
  updated: number
  unchanged: number
  /** Balance columns no account maps to (skipped). */
  unmappedColumns: string[]
  perAccount: { code: string; name: string; snapshots: number }[]
}

/** @public Named in cli.ts's exported return type (TS4058). */
export interface ProposedRuleSummary extends ProposedRule {
  categorySlug: string
}

export interface HistoryImportResult {
  /** Valid rows in the transactions file. */
  rows: number
  parseIssues: ParseIssue[]
  balanceParseIssues: ParseIssue[]
  accounts: AccountImportResult[]
  /** Rows skipped because their `Compte` code maps to no account. */
  unmappedAccountCodes: { code: string; rows: number }[]
  /** Inserted rows flagged for review. */
  needsReview: number
  /** Why rows (all mapped rows, inserted or not) are flagged for review. */
  reviewReasons: Partial<Record<ReviewReason, number>>
  categoryMapping: CategoryMappingCount[]
  /** Sheet slugs with no mapping, with their row counts. */
  unmappedCategories: { sheetSlug: string; rows: number }[]
  unknownGroups: { group: string; rows: number }[]
  conflicts: ConflictDetail[]
  /** Transfers between two cash accounts whose two sides were linked (#296). */
  transfersLinked: number
  snapshots: SnapshotResult | null
  rules: {
    proposed: ProposedRuleSummary[]
    created: number
    skippedCovered: number
    skippedTooBroad: number
  }
}
