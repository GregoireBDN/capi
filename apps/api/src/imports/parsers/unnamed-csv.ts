import { type CsvRecord, isBlankRecord, readCsv } from '#/common/files/read-csv'
import type { ParseIssue } from '#/common/files/parse-issue'
import { CsvFormatError, decodeCsv } from '#/imports/profiles/read-table'
import {
  parseAmountToCents,
  parseDateWithFormat,
  readsAsDate,
} from '#/imports/profiles/values'
import {
  issueCells,
  type ParsedRow,
  type ParseResult,
  readCashRow,
  tryParse,
} from './parsed-row'

/**
 * Bank exports without column names (BNP Paribas, LCL, #1653): `;`, dates as
 * `dd/mm/yyyy`, amounts with a comma or a point. No real file was seen, only
 * public descriptions: each reader recognises its layout strictly, and a
 * file that differs is left to the usual « format inconnu ».
 */
export const UNNAMED_DELIMITER = ';'

const DATE_FORMAT = 'dd/mm/yyyy'

export const isDate = (cell: string) => readsAsDate(cell, DATE_FORMAT)

/** Whether a cell is an amount with its cents or a bare number of euros. */
export const isAmount = (cell: string) => tryParse(cell, centsOf) !== undefined

const centsOf = (cell: string) => parseAmountToCents(cell, null)

/** A record's trimmed cells, the blank ones at its end left out. */
export function cellsOf(record: CsvRecord): string[] {
  const cells = record.fields.map((field) => field.trim())
  while (cells.length > 0 && cells[cells.length - 1] === '') cells.pop()
  return cells
}

/** The first `count` records of a text. */
export function firstRecords(text: string, count: number): CsvRecord[] {
  return readCsv(text, UNNAMED_DELIMITER, { maxRecords: count }).records
}

/** The last filled line's cells, read without the lines before it (#859). */
export function lastCells(text: string): string[] {
  const line = text.trimEnd()
  const start = Math.max(line.lastIndexOf('\n'), line.lastIndexOf('\r')) + 1
  const [record] = readCsv(line.slice(start), UNNAMED_DELIMITER).records
  return record && !isBlankRecord(record) ? cellsOf(record) : []
}

/** « Colonne 3 »: what a column without a name is called in the preview. */
export const columnName = (index: number) => `Colonne ${index + 1}`

/** How a line without column names gives a bank row. */
export interface UnnamedLayout {
  /** Whether the file is in this layout, from its text. */
  accepts: (text: string) => boolean
  /** A line that is not an operation (the account and its balance). */
  isOther: (cells: string[]) => boolean
  /** Most cells an operation has. */
  width: number
  amountAt: number
  /** The label, '' when none is found, and the columns it was read from. */
  label: (cells: string[]) => { text: string; from: number[] }
}

/**
 * The operations of a file in `layout`. The lines that are not operations
 * and the filled columns no row reads are named in `ignoredColumns`, never
 * dropped silently.
 *
 * @throws {CsvFormatError} when the file is not in the layout.
 */
export function parseUnnamedCsv(
  bytes: Buffer,
  layout: UnnamedLayout,
): ParseResult {
  const { text } = decodeCsv(bytes, null)
  if (!layout.accepts(text)) throw new CsvFormatError(NOT_THIS_LAYOUT)
  const { records, unterminatedLines } = readCsv(text, UNNAMED_DELIMITER)
  const rows: ParsedRow[] = []
  const issues: ParseIssue[] = unterminatedLines.map((lineNumber) => ({
    lineNumber,
    message: 'Unterminated quoted field',
  }))
  const others: string[] = []
  const filled = new Set<number>()
  const read = new Set<number>([0, layout.amountAt])
  for (const record of records) {
    const { lineNumber } = record
    const cells = cellsOf(record)
    if (layout.isOther(cells)) {
      others.push(`ligne ${lineNumber}`)
      continue
    }
    const { row, issue, labelFrom } = readOperation(cells, layout)
    if (row) {
      rows.push({ lineNumber, ...row })
      labelFrom.forEach((index) => read.add(index))
      cells.forEach((cell, i) => cell !== '' && filled.add(i))
    } else issues.push({ lineNumber, ...issue })
  }
  // A first and a last line at most: more is another layout.
  if (others.length > 2) throw new CsvFormatError(NOT_THIS_LAYOUT)
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  const unread = [...filled]
    .filter((index) => !read.has(index))
    .sort((a, b) => a - b)
  return {
    rows,
    issues,
    ignoredColumns: [...others, ...unread.map(columnName)],
  }
}

const NOT_THIS_LAYOUT = 'Not the layout of this bank'
/** Longest label kept, as the import profiles do. */
const MAX_LABEL_LENGTH = 500

type Operation =
  | { row: Omit<ParsedRow, 'lineNumber'>; issue?: undefined }
  | { row?: undefined; issue: Omit<ParseIssue, 'lineNumber'> }

/** A line read as an operation, or why it is not one. */
function readOperation(
  cells: string[],
  { width, amountAt, label: labelOf }: UnnamedLayout,
): Operation & { labelFrom: number[] } {
  const label = labelOf(cells)
  const labelFrom = label.from
  if (cells.length > width) {
    return {
      issue: { message: `Expected ${width} fields, found ${cells.length}` },
      labelFrom,
    }
  }
  const values = { date: cells[0] ?? '', label: label.text }
  const result = readCashRow({
    cell: (field) =>
      field === 'date' || field === 'label' ? values[field] : '',
    date: (cell) => parseDateWithFormat(cell, DATE_FORMAT),
    cents: centsOf,
    amountCents: (errors) => {
      const cents = tryParse(cells[amountAt] ?? '', centsOf)
      if (cents === undefined) errors.push('Invalid amount')
      return cents
    },
    maxLabelLength: MAX_LABEL_LENGTH,
  })
  if ('row' in result) return { row: result.row, labelFrom }
  const names = cells.map((_, i) => columnName(i))
  const shown = { date: 0, amount: amountAt, label: labelFrom[0] }
  return {
    issue: {
      message: result.error,
      cells: issueCells(names, cells, shown),
      draft: result.draft,
    },
    labelFrom,
  }
}
