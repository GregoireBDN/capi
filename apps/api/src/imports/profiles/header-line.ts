import { type CsvLineStart, headerKey, readCsv } from '#/common/files/read-csv'
import { guessCashColumns, namesCashRow } from './cash-columns'
import { type CsvDelimiter, DATE_FORMATS } from './profile.types'
import { readsAsDate } from './values'

/**
 * The line of a bank file's column names when the bank writes the account,
 * the date and the balance above it (La Banque Postale, Crédit Agricole,
 * #1653). Pure: what those lines hold is never returned.
 */
export interface HeaderLine extends CsvLineStart {
  delimiter: CsvDelimiter
}

/** Filled lines looked at: the banks known write one to seven above. */
const MAX_LINES_LOOKED_AT = 20
/** No bank names its columns on a line this long. */
const MAX_HEADER_LENGTH = 1000
/** Records after the names in which a date must read. */
const RECORDS_CHECKED = 3

/**
 * The line holding the column names, when it is not the first filled one:
 * the first line that names a date, a label and an amount (or a debit and a
 * credit), followed by a line whose date reads, or by nothing. Null when the
 * first line names them itself, and when no line does: the first line is
 * then the header, as always.
 */
export function headerBelowTop(
  text: string,
  delimiters: readonly CsvDelimiter[],
): HeaderLine | null {
  let top = true
  for (const line of filledLines(text, MAX_LINES_LOOKED_AT)) {
    const words = text.slice(line.at, line.end)
    for (const delimiter of delimiters) {
      const date = dateColumn(words, delimiter)
      if (date === null) continue
      if (top) return null
      const { at, lineNumber } = line
      if (datesFollow(text, { at, lineNumber, delimiter }, date)) {
        return { at, lineNumber, delimiter }
      }
    }
    top = false
  }
  return null
}

/** The date's column when `line` names a bank row's columns, else null. */
function dateColumn(line: string, delimiter: CsvDelimiter): number | null {
  if (line.length > MAX_HEADER_LENGTH) return null
  const [record] = readCsv(line, delimiter).records
  if (!record) return null
  const columns = guessCashColumns(record.fields.map(headerKey))
  return namesCashRow(columns) ? columns.date! : null
}

function datesFollow(text: string, header: HeaderLine, date: number): boolean {
  const { records } = readCsv(text, header.delimiter, {
    from: header,
    maxRecords: 1 + RECORDS_CHECKED,
  })
  const after = records.slice(1)
  return (
    after.length === 0 ||
    after.some(({ fields }) =>
      DATE_FORMATS.some((format) => readsAsDate(fields[date] ?? '', format)),
    )
  )
}

interface FilledLine extends CsvLineStart {
  /** Index after its last character. */
  end: number
}

/**
 * The first `max` lines holding more than whitespace, found without
 * splitting the text (#859).
 */
export function* filledLines(text: string, max: number): Generator<FilledLine> {
  let at = text.charCodeAt(0) === 0xfeff ? 1 : 0
  let lineNumber = 1
  let found = 0
  while (at < text.length && found < max) {
    let end = at
    while (end < text.length && !isBreak(text.charCodeAt(end))) end++
    if (text.slice(at, end).trim() !== '') {
      found++
      yield { at, end, lineNumber }
    }
    const crlf = text.charCodeAt(end) === CR && text.charCodeAt(end + 1) === LF
    at = end + (crlf ? 2 : 1)
    lineNumber++
  }
}

const CR = 0x0d
const LF = 0x0a

function isBreak(code: number): boolean {
  return code === CR || code === LF
}
