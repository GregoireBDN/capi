/**
 * The issues a file reader reports for the lines it cannot read (#974):
 * shared by the bank, crypto and history readers, shown in their previews.
 */

/**
 * A problem found on one line. `message` must never contain amounts, balances
 * or labels (it may end up in logs or in the UI).
 */
export interface ParseIssue {
  lineNumber: number
  message: string
  /**
   * The line's cells as written, named by the header's column (#433): what
   * the owner reads to fix the line in the preview. Holds file contents:
   * kept in the pending preview only, never logged, never in `message`.
   * Absent when the line could not be split (an unclosed quote).
   */
  cells?: IssueCell[]
  /**
   * What could be read from the line, each field null when it could not:
   * the fix form starts from it. Same privacy as `cells`.
   */
  draft?: IssueDraft
}

/** The fields of a bank row a cell can feed. */
export type IssueCellField =
  | 'date'
  | 'valueDate'
  | 'amount'
  | 'debit'
  | 'credit'
  | 'label'
  | 'balance'

/** One cell of an unreadable line; `column` is '' past the header's end. */
export interface IssueCell {
  column: string
  value: string
  /** The field the column is read as; null for a column the format ignores. */
  field: IssueCellField | null
}

/** The fields of an unreadable line that could be read (#433). */
export interface IssueDraft {
  bookingDate: string | null
  valueDate: string | null
  amountCents: number | null
  balanceAfterCents: number | null
  rawLabel: string | null
}
