import type {
  CommitImportDto,
  ConflictAction,
  ExpectedDecision,
  ImportPreviewRowDto,
} from '#/api'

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
   * Rows whose match with a manual transaction the owner undid (#1019): the
   * row is imported on its own, the manual one stays.
   */
  unlinked?: Record<number, boolean | undefined>
}

export const EMPTY_CHOICES: PreviewChoices = {
  conflicts: {},
  categories: {},
  expected: {},
  unlinked: {},
}

export function conflictAction(
  row: ImportPreviewRowDto,
  choices: PreviewChoices,
): ConflictAction {
  return choices.conflicts[row.lineNumber] ?? 'skip'
}

/** New rows, and conflicts the user chose to import. */
export function willImport(
  row: ImportPreviewRowDto,
  choices: PreviewChoices,
): boolean {
  if (row.status === 'new') return true
  return row.status === 'conflict' && conflictAction(row, choices) === 'import'
}

/** The owner undid the row's match with a manual transaction (#1019). */
export function isUnlinked(
  row: ImportPreviewRowDto,
  choices: PreviewChoices,
): boolean {
  return !!row.manualMatch && !!choices.unlinked?.[row.lineNumber]
}

/**
 * The category the row will be stored with (null: uncategorized, or left
 * to the rules once its match is undone).
 */
export function effectiveCategoryId(
  row: ImportPreviewRowDto,
  choices: PreviewChoices,
): string | null {
  const picked = choices.categories[row.lineNumber]
  if (picked) return picked
  return isUnlinked(row, choices) ? null : row.categoryId
}

/**
 * Commit body: an explicit decision for every conflict, and a category
 * override only for rows that will be imported and whose category changed.
 */
export function buildCommitPayload(
  rows: ImportPreviewRowDto[],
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
  const unlinkedRows = rows
    .filter((row) => willImport(row, choices) && isUnlinked(row, choices))
    .map((row) => row.index)
  return {
    conflictResolutions,
    categoryOverrides,
    ...(expectedDecisions.length > 0 && { expectedDecisions }),
    ...(unlinkedRows.length > 0 && { unlinkedRows }),
  }
}

/** Imported rows that will land in the review queue (no rule, no pick). */
export function countForReview(
  rows: ImportPreviewRowDto[],
  choices: PreviewChoices,
): number {
  return rows.filter(
    (row) =>
      willImport(row, choices) &&
      row.needsReview &&
      choices.categories[row.lineNumber] === undefined,
  ).length
}
