/**
 * The preview of an import (#433, #661, #1019), for the web and the phone:
 * the choices made on it, what « Valider » sends, its sections, its counts
 * and what the end says. Amounts are integer cents.
 */

import { formatCents } from './money'
import { plural } from './plural'
import { rowEditsOf, saidSomething } from './statement-line'
import type { LineEdit, RowEditBody } from './statement-line'
import { formatShortDay, formatShortPeriod } from './statements'

export type ConflictAction = 'import' | 'skip'
export type ExpectedDecision = 'end' | 'keep' | 'delete'
export type DeclinedDecision = 'keep' | 'delete'

/** What the rules read of a row of the preview. */
export interface PreviewRow {
  index: number
  lineNumber: number
  amountCents: number
  status: 'new' | 'duplicate' | 'conflict'
  categoryId: string | null
  needsReview: boolean
  manualMatch: { expected: object | null } | null
}

/** What « Valider » sends. */
export interface CommitImportDto {
  conflictResolutions?: { rowIndex: number; action: ConflictAction }[]
  categoryOverrides?: { rowIndex: number; categoryId: string }[]
  expectedDecisions?: { transactionId: string; action: ExpectedDecision }[]
  declinedDecisions?: { transactionId: string; action: DeclinedDecision }[]
  unlinkedRows?: number[]
  rowEdits?: RowEditBody[]
}

/**
 * Choices made in the preview, keyed by the row's line in the file: a line
 * typed in the preview (#433) renumbers the rows, never the lines.
 */
export interface PreviewChoices {
  /** Conflict rows only; a conflict without a choice is skipped. */
  conflicts: Record<number, ConflictAction | undefined>
  /** Category picked in place of the proposed one. */
  categories: Record<number, string | undefined>
  /**
   * What becomes of an expected charge the file does not have (#661), by
   * its transaction id; kept (and flagged for review) without a choice.
   */
  expected?: Record<string, ExpectedDecision | undefined>
  /**
   * What becomes of a captured payment the file lacks, maybe declined
   * (#1865), by its transaction id; asked again in « Paiements notés » without
   * a choice.
   */
  declined?: Record<string, DeclinedDecision | undefined>
  /**
   * Rows whose match with a manual transaction the owner undid (#1019): the
   * row is imported on its own, the manual one stays.
   */
  unlinked?: Record<number, boolean | undefined>
  /** What the owner says of a line: a repayment, a subscription… (#1833). */
  edits?: Record<number, LineEdit | undefined>
}

export const EMPTY_CHOICES: PreviewChoices = {
  conflicts: {},
  categories: {},
  expected: {},
  declined: {},
  unlinked: {},
  edits: {},
}

export function conflictAction(
  row: PreviewRow,
  choices: PreviewChoices,
): ConflictAction {
  return choices.conflicts[row.lineNumber] ?? 'skip'
}

/** New rows, and conflicts the user chose to import. */
export function willImport(row: PreviewRow, choices: PreviewChoices): boolean {
  if (row.status === 'new') return true
  return row.status === 'conflict' && conflictAction(row, choices) === 'import'
}

/** The owner undid the row's match with a manual transaction (#1019). */
export function isUnlinked(row: PreviewRow, choices: PreviewChoices): boolean {
  return !!row.manualMatch && !!choices.unlinked?.[row.lineNumber]
}

/**
 * The category the row will be stored with (null: uncategorized, or left
 * to the rules once its match is undone).
 */
export function effectiveCategoryId(
  row: PreviewRow,
  choices: PreviewChoices,
): string | null {
  const picked = choices.categories[row.lineNumber]
  if (picked) return picked
  return isUnlinked(row, choices) ? null : row.categoryId
}

/** The choices with what a line's panel said (#1833), its category too. */
export function withLineSaid(
  choices: PreviewChoices,
  row: PreviewRow,
  { edit, categoryId }: { edit: LineEdit; categoryId: string | null },
): PreviewChoices {
  return {
    ...choices,
    categories: {
      ...choices.categories,
      [row.lineNumber]:
        categoryId && categoryId !== row.categoryId ? categoryId : undefined,
    },
    edits: {
      ...choices.edits,
      [row.lineNumber]: saidSomething(edit) ? edit : undefined,
    },
  }
}

/**
 * Commit body: an explicit decision for every conflict, and a category
 * override only for rows that will be imported and whose category changed.
 */
export function buildCommitPayload(
  rows: PreviewRow[],
  choices: PreviewChoices,
): CommitImportDto {
  const conflictResolutions = rows
    .filter((row) => row.status === 'conflict')
    .map((row) => ({
      rowIndex: row.index,
      action: conflictAction(row, choices),
    }))
  const categoryOverrides = rows.flatMap((row) => {
    const categoryId = choices.categories[row.lineNumber]
    if (!categoryId) return []
    if (categoryId === row.categoryId && !isUnlinked(row, choices)) return []
    if (!willImport(row, choices)) return []
    return [{ rowIndex: row.index, categoryId }]
  })
  const expectedDecisions = Object.entries(choices.expected ?? {}).flatMap(
    ([transactionId, action]) =>
      action && action !== 'keep' ? [{ transactionId, action }] : [],
  )
  const declinedDecisions = Object.entries(choices.declined ?? {}).flatMap(
    ([transactionId, action]) => (action ? [{ transactionId, action }] : []),
  )
  const unlinkedRows = rows
    .filter((row) => willImport(row, choices) && isUnlinked(row, choices))
    .map((row) => row.index)
  const rowEdits = rowEditsOf(
    rows.filter((row) => willImport(row, choices)),
    choices.edits ?? {},
  )
  return {
    conflictResolutions,
    categoryOverrides,
    ...(expectedDecisions.length > 0 && { expectedDecisions }),
    ...(declinedDecisions.length > 0 && { declinedDecisions }),
    ...(unlinkedRows.length > 0 && { unlinkedRows }),
    ...(rowEdits.length > 0 && { rowEdits }),
  }
}

/** Imported rows that will land in the review queue (no rule, no pick). */
export function countForReview(
  rows: PreviewRow[],
  choices: PreviewChoices,
): number {
  return rows.filter(
    (row) =>
      willImport(row, choices) &&
      row.needsReview &&
      choices.categories[row.lineNumber] === undefined,
  ).length
}

/** Manual and expected matches are told apart (#661 has its own panel). */
export const isFoundPayment = (row: PreviewRow): boolean =>
  row.status === 'new' && !!row.manualMatch && !row.manualMatch.expected

const byLine = <T extends { lineNumber: number }>(a: T, b: T) =>
  a.lineNumber - b.lineNumber

/**
 * The lines of the file by kind (#1019, « A · Sections »), in the file's
 * order: the probable duplicates, the payments found, the new operations
 * and the lines already imported.
 */
export function previewSections<T extends PreviewRow>(
  rows: readonly T[],
): { conflicts: T[]; found: T[]; news: T[]; duplicates: T[] } {
  const sorted = [...rows].sort(byLine)
  return {
    conflicts: sorted.filter((row) => row.status === 'conflict'),
    found: sorted.filter(isFoundPayment),
    news: sorted.filter((row) => row.status === 'new' && !isFoundPayment(row)),
    duplicates: sorted.filter((row) => row.status === 'duplicate'),
  }
}

/** What the preview's figure adds up: the rows that will be imported. */
export function previewTotals(
  rows: readonly PreviewRow[],
  choices: PreviewChoices,
): { netCents: number; merged: number } {
  const imported = rows.filter((row) => willImport(row, choices))
  return {
    netCents: imported.reduce((sum, row) => sum + row.amountCents, 0),
    // Rows replacing a payment noted by hand are merged, not added (#1019).
    merged: imported.filter(
      (row) => isFoundPayment(row) && !isUnlinked(row, choices),
    ).length,
  }
}

/** The counts of a preview or of a committed import. */
export interface ImportCounts {
  new: number
  duplicates: number
  conflicts: number
  issues: number
  inserted: number
  skipped: number
}

/** « 3 nouvelles · 12 déjà là »: what the file holds, in a few words. */
export function countsText(counts: ImportCounts, replacing: number): string {
  return [
    counts.issues > 0 && plural(counts.issues, 'à corriger', 'à corriger'),
    counts.conflicts > 0 && plural(counts.conflicts, 'doublon ?', 'doublons ?'),
    replacing > 0 && plural(replacing, 'à fusionner', 'à fusionner'),
    (counts.new > replacing || replacing === 0) &&
      plural(counts.new - replacing, 'nouvelle', 'nouvelles'),
    counts.duplicates > 0 && `${counts.duplicates} déjà là`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** « Compte courant · 1 → 28 févr. », over the preview's figure. */
export const previewLabel = (
  detail: {
    accountName: string
    periodStart: string | null
    periodEnd: string | null
  },
  thisYear: string,
): string =>
  `${detail.accountName} · ${formatShortPeriod(detail.periodStart, detail.periodEnd, thisYear)}`

/** Where the balances of a file stop following. */
export interface ContinuityGap {
  lineNumber: number
  expectedCents: number
  actualCents: number
  fromDate: string | null
  toDate: string
}

const gapCents = (gap: ContinuityGap) =>
  formatCents(gap.actualCents - gap.expectedCents)

/**
 * « Avant le 3 mars · écart −12,00 € », « 3 → 4 mars · écart −12,00 € »: said
 * only when the balances do not follow. Balances that follow, or a file
 * without balances, say nothing.
 */
export function continuityLines(report: {
  checked: boolean
  ok: boolean
  gaps: ContinuityGap[]
  openingMismatch: ContinuityGap | null
}): string[] {
  if (!report.checked || report.ok) return []
  const opening = report.openingMismatch
  return [
    ...(opening
      ? [
          `Avant le ${formatShortDay(opening.toDate, opening.toDate.slice(0, 4))} · écart ${gapCents(opening)}`,
        ]
      : []),
    ...report.gaps.map(
      (gap) =>
        `${formatShortPeriod(gap.fromDate ?? gap.toDate, gap.toDate, gap.toDate.slice(0, 4))} · écart ${gapCents(gap)}`,
    ),
  ]
}

/** « opérations ajoutées », under their count on the page of a done import. */
export const addedWords = (count: number): string =>
  count > 1 ? 'opérations ajoutées' : 'opération ajoutée'

/** « 2 y étaient déjà · 1 ligne illisible », under what was added. */
export function committedDetails(counts: ImportCounts): string {
  return [
    counts.duplicates > 0 &&
      plural(counts.duplicates, 'y était déjà', 'y étaient déjà'),
    counts.skipped > 0 && plural(counts.skipped, 'écartée', 'écartées'),
    counts.issues > 0 &&
      plural(counts.issues, 'ligne illisible', 'lignes illisibles'),
  ]
    .filter(Boolean)
    .join(' · ')
}

/** The statement's title in the vault: its file name, without `.pdf`. */
export function pdfTitle(fileName: string, fallback = 'Relevé'): string {
  return (
    fileName
      .replace(/\.pdf$/i, '')
      .trim()
      .slice(0, 200) || fallback
  )
}

/**
 * A foreign amount as typed (`-14.990`, `USD`) → `14,99 USD`, read from its
 * digits, never through a float: trailing zeros past the cents dropped.
 */
export function formatForeign({
  amount,
  currency,
}: {
  amount: string
  currency: string
}): string {
  const [units, decimals = ''] = amount.replace(/^[-+]/, '').split('.')
  const cents = decimals.padEnd(2, '0')
  const shown =
    cents.length > 2 ? cents.replace(/0+$/, '').padEnd(2, '0') : cents
  return `${units},${shown} ${currency}`
}
