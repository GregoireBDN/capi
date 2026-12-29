/**
 * The first operations of a bank export, as they read before it is imported
 * (#1640): a CSV is shown as a list of operations, never as a page. Read
 * from what the API saw of the file and the columns it guessed; the import
 * itself reads the file again, with the API's own readers.
 */

import { parseAmountToCents } from './amounts/statement'
import { monthOf } from './calendar'
import { startFormat } from './import-format'
import type { CsvDateFormat, CsvInspection } from './import-format'

export interface CsvRow {
  /** `YYYY-MM-DD`. */
  date: string
  label: string
  cents: number
}

export interface CsvRows {
  /** The operations of the whole file. */
  count: number
  /** The first ones; none when its columns are not known yet. */
  rows: CsvRow[]
  /** `YYYY-MM` of the rows read, when they all have the same one. */
  month: string | null
}

const ORDER: Record<CsvDateFormat, ('y' | 'm' | 'd')[]> = {
  'dd/mm/yyyy': ['d', 'm', 'y'],
  'yyyy-mm-dd': ['y', 'm', 'd'],
  'dd-mm-yyyy': ['d', 'm', 'y'],
  'dd.mm.yyyy': ['d', 'm', 'y'],
  'dd/mm/yy': ['d', 'm', 'y'],
  'mm/dd/yyyy': ['m', 'd', 'y'],
}

/** A date as the file writes it → `YYYY-MM-DD`, or null. */
function readDate(text: string, format: CsvDateFormat): string | null {
  const parts = text.trim().split(/[/.-]/)
  if (parts.length !== 3 || parts.some((part) => !/^\d{1,4}$/.test(part)))
    return null
  const part = (name: 'y' | 'm' | 'd') => parts[ORDER[format].indexOf(name)]
  const year = part('y').length === 2 ? `20${part('y')}` : part('y')
  const [month, day] = [part('m').padStart(2, '0'), part('d').padStart(2, '0')]
  if (year.length !== 4 || month > '12' || day > '31') return null
  return `${year}-${month}-${day}`
}

export function csvRows(
  /** Its lines too, the first one apart. */
  inspection: CsvInspection & { lineCount: number },
): CsvRows {
  const { mapping, dateFormat, decimal, mode } = startFormat(inspection)
  const cell = (line: readonly string[], header: string) =>
    header ? (line[inspection.headers.indexOf(header)] ?? '').trim() : ''
  const cents = (line: readonly string[], header: string) => {
    const text = cell(line, header)
    // « 1,234.56 »: the comma separates thousands there.
    return parseAmountToCents(decimal === '.' ? text.replace(/,/g, '') : text)
  }
  const amount = (line: readonly string[]) => {
    if (mode === 'amount') return cents(line, mapping.amount)
    const credit = cents(line, mapping.credit)
    if (credit) return Math.abs(credit)
    const debit = cents(line, mapping.debit)
    return debit === null ? credit : -Math.abs(debit)
  }
  const rows = inspection.sample.flatMap((line): CsvRow[] => {
    const date = readDate(cell(line, mapping.date), dateFormat)
    const label = cell(line, mapping.label)
    const value = amount(line)
    return date && label && value !== null
      ? [{ date, label, cents: value }]
      : []
  })
  return { count: inspection.lineCount, rows, month: onlyMonth(rows) }
}

function onlyMonth(rows: readonly CsvRow[]): string | null {
  const months = new Set(rows.map(({ date }) => monthOf(date)))
  return months.size === 1 ? ([...months][0] ?? null) : null
}

/** As many as the picture of an export shows. */
const SHOWN = 6

/** The same picture once the statement was read (« La suite », #1648). */
export function readRows(
  read: readonly {
    bookingDate: string
    rawLabel: string
    amountCents: number
  }[],
): CsvRows {
  const rows = read.map(({ bookingDate, rawLabel, amountCents }) => ({
    date: bookingDate,
    label: rawLabel,
    cents: amountCents,
  }))
  return {
    count: rows.length,
    rows: rows.slice(0, SHOWN),
    month: onlyMonth(rows),
  }
}
