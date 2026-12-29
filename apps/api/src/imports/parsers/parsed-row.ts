import type {
  IssueCell,
  IssueCellField,
  IssueDraft,
  ParseIssue,
} from '#/common/files/parse-issue'

/**
 * Bank-agnostic output of a statement parser. Later import steps
 * (normalization, deduplication, categorization) build on these types.
 */
export interface ParsedRow {
  /** 1-based physical line in the file (the header is line 1). */
  lineNumber: number
  /** Booking date, `YYYY-MM-DD` calendar date. */
  bookingDate: string
  /** Value date, `YYYY-MM-DD` calendar date, when the file provides one. */
  valueDate: string | null
  /** Signed integer cents: debit negative, credit positive. */
  amountCents: number
  /** Running balance after this row, in integer cents, when provided. */
  balanceAfterCents: number | null
  /** Label as exported: trimmed, internal whitespace collapsed. */
  rawLabel: string
  /**
   * The file says it is a move to or from the owner's investments (#1654):
   * a `transfer`, never an expense or an income, until a rule or the owner
   * gives it a category.
   */
  ownMove?: boolean
}

/**
 * The cells of a line, named by the header's columns, with the field each
 * column is read as (`fieldsByIndex`: field → column index).
 */
export function issueCells(
  header: string[],
  fields: string[],
  fieldsByIndex: Partial<Record<string, number>>,
): IssueCell[] {
  const fieldAt = new Map<number, IssueCellField>()
  for (const [field, index] of Object.entries(fieldsByIndex)) {
    if (index !== undefined && isIssueCellField(field)) {
      fieldAt.set(index, field)
    }
  }
  return fields.slice(0, MAX_ISSUE_CELLS).map((value, index) => ({
    column: (header[index] ?? '').trim(),
    value,
    field: fieldAt.get(index) ?? null,
  }))
}

/** No bank has so many columns; a line of 5 MB of separators does (#859). */
const MAX_ISSUE_CELLS = 100

const ISSUE_CELL_FIELDS: readonly string[] = [
  'date',
  'valueDate',
  'amount',
  'debit',
  'credit',
  'label',
  'balance',
]

function isIssueCellField(field: string): field is IssueCellField {
  return ISSUE_CELL_FIELDS.includes(field)
}

export interface ParseResult {
  /** Valid rows, in file order. */
  rows: ParsedRow[]
  /** Skipped lines, in file order. */
  issues: ParseIssue[]
  /**
   * Header columns the parser does not read, by their name in the file
   * (#431): shown in the preview, never imported silently.
   */
  ignoredColumns?: string[]
}

/** A bank row before its line number, or why it was refused. */
export type CashRowResult =
  | { row: Omit<ParsedRow, 'lineNumber'> }
  | { error: string; draft: IssueDraft }

/** How a bank file's cells are read (CIC parser, import profiles). */
export interface CashCellReader {
  /** The trimmed cell of a field, `''` when the file has no such column. */
  cell: (field: 'date' | 'valueDate' | 'balance' | 'label') => string
  /** A date cell as a `YYYY-MM-DD` calendar date; throws when invalid. */
  date: (text: string) => string
  /** An amount cell in integer cents; throws when invalid. */
  cents: (text: string) => number
  /** The row's signed amount, pushing its own errors. */
  amountCents: (errors: string[]) => number | undefined
  /** Labels are cut to this length. */
  maxLabelLength?: number
}

/**
 * A bank row read from its cells, every problem of the row listed (date,
 * value date, amount, balance, label), with what could be read kept for the
 * preview's issue.
 */
export function readCashRow(reader: CashCellReader): CashRowResult {
  const { cell, date, cents } = reader
  const errors: string[] = []

  const bookingDate = tryParse(cell('date'), date)
  if (bookingDate === undefined) errors.push('Invalid or missing date')

  const valueDateCell = cell('valueDate')
  const valueDate = valueDateCell === '' ? null : tryParse(valueDateCell, date)
  if (valueDate === undefined) errors.push('Invalid value date')

  const amountCents = reader.amountCents(errors)

  const balanceCell = cell('balance')
  const balanceAfterCents =
    balanceCell === '' ? null : tryParse(balanceCell, cents)
  if (balanceAfterCents === undefined) errors.push('Invalid balance')

  const rawLabel = cell('label')
    .replace(/\s+/g, ' ')
    .slice(0, reader.maxLabelLength)
  if (rawLabel === '') errors.push('Missing label')

  return cashRowResult(errors, {
    bookingDate,
    valueDate,
    amountCents,
    balanceAfterCents,
    rawLabel,
  })
}

/** The fields read from a bank row's cells, undefined where one failed. */
interface ReadCash {
  bookingDate: string | undefined
  valueDate: string | null | undefined
  amountCents: number | undefined
  balanceAfterCents: number | null | undefined
  rawLabel: string
}

/** The row, or its errors with what could be read for the preview. */
function cashRowResult(errors: string[], read: ReadCash): CashRowResult {
  const { bookingDate, valueDate, amountCents, balanceAfterCents, rawLabel } =
    read
  if (
    errors.length > 0 ||
    bookingDate === undefined ||
    valueDate === undefined ||
    amountCents === undefined ||
    balanceAfterCents === undefined
  ) {
    return {
      error: errors.join('; '),
      draft: {
        bookingDate: bookingDate ?? null,
        valueDate: valueDate ?? null,
        amountCents: amountCents ?? null,
        balanceAfterCents: balanceAfterCents ?? null,
        rawLabel: rawLabel === '' ? null : rawLabel,
      },
    }
  }
  return {
    row: { bookingDate, valueDate, amountCents, balanceAfterCents, rawLabel },
  }
}

/** `parse(value)`, or undefined when it throws. */
export function tryParse<T>(
  value: string,
  parse: (s: string) => T,
): T | undefined {
  try {
    return parse(value)
  } catch {
    return undefined
  }
}
