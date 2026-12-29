import type { CsvRecord } from '#/common/files/read-csv'
import type { ParseIssue } from '#/common/files/parse-issue'
import {
  CsvFormatError,
  type CsvTable,
  readCsvTable,
  unusedColumns,
} from '#/imports/profiles/read-table'
import { parseDateWithFormat, sumExactToCents } from '#/imports/profiles/values'
import {
  issueCells,
  type ParsedRow,
  type ParseResult,
  readCashRow,
  tryParse,
} from './parsed-row'

/**
 * Trade Republic's « Exportation de transactions » (#1654), one CSV for the
 * cash account and the securities, as smartkontoauszug.de and the Portfolio
 * Performance forum describe it (read 2026-12-29), no real file seen.
 *
 * - What moves the cash is `amount + fee + tax`, each signed, written with
 *   six decimals: summed exactly, a sum that is not whole cents is listed as
 *   an invalid line, never rounded.
 * - `CASH` rows are operations; `TRADING` and `CORPORATE_ACTION` rows with
 *   money are moves to or from the investments (`ownMove`); rows of
 *   securities without money (`DELIVERY`, a split) are left out and counted.
 * - The other person's IBAN is never kept: neither its column nor its
 *   copy in the description.
 */

/** Columns the reader needs, as header keys (`headerKey`). */
const REQUIRED = [
  'date',
  'category',
  'type',
  'amount',
  'fee',
  'tax',
  'currency',
  'description',
  'transaction id',
] as const

/** The others the export is known to have: known, so not listed as ignored. */
const KNOWN = [
  'datetime',
  'account type',
  'asset class',
  'name',
  'symbol',
  'shares',
  'price',
  'original amount',
  'original currency',
  'fx rate',
  'counterparty name',
  'counterparty iban',
  'payment reference',
  'mcc code',
] as const

type Column = (typeof REQUIRED)[number] | (typeof KNOWN)[number]
type Cell = (column: Column) => string

/** The cash account; the export names others apart (a PEA, a child's). */
const MAIN_ACCOUNT = 'DEFAULT'
/** Categories whose money comes from or goes to the investments. */
const INVESTMENTS = ['TRADING', 'CORPORATE_ACTION']
const SECURITIES_ONLY = 'DELIVERY'
const CATEGORIES = ['CASH', ...INVESTMENTS, SECURITIES_ONLY]

/** Sign of `amount` on a buy and a sale, checked on every one. */
const TRADE_SIGN: Record<string, 1 | -1> = { BUY: -1, SELL: 1 }

const MAX_LABEL_LENGTH = 500
/** An IBAN written in one piece: longer than any ISIN. */
const IBAN = /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g

export function isTradeRepublicHeader(headerKeys: string[]): boolean {
  return REQUIRED.every((key) => headerKeys.includes(key))
}

type LineResult =
  | { row: Omit<ParsedRow, 'lineNumber'> }
  | { error: string; draft?: ParseIssue['draft'] }
  | { leftOut: 'securities' | 'account' }

/** @throws {CsvFormatError} when the file is not this export. */
export function parseTradeRepublicCsv(bytes: Buffer): ParseResult {
  const table = readCsvTable(bytes, { encoding: null, delimiter: null })
  if (!isTradeRepublicHeader(table.headerKeys)) {
    throw new CsvFormatError('Not the Trade Republic export')
  }
  const rows: ParsedRow[] = []
  const issues: ParseIssue[] = table.unterminatedLines.map((lineNumber) => ({
    lineNumber,
    message: 'Unterminated quoted field',
  }))
  const leftOut = { securities: 0, account: 0 }
  for (const record of table.records) {
    const { lineNumber } = record
    const result = readLine(table, record)
    if ('row' in result) rows.push({ lineNumber, ...result.row })
    else if ('leftOut' in result) leftOut[result.leftOut]++
    else {
      issues.push({
        lineNumber,
        message: result.error,
        cells: shownCells(table, record),
        draft: result.draft,
      })
    }
  }
  issues.sort((a, b) => a.lineNumber - b.lineNumber)
  return {
    rows,
    issues,
    ignoredColumns: [
      ...leftOutNames(leftOut),
      ...unusedColumns(table, knownColumns(table)),
    ],
  }
}

function readLine(table: CsvTable, record: CsvRecord): LineResult {
  if (record.fields.length !== table.header.fields.length) {
    return {
      error: `Expected ${table.header.fields.length} fields, found ${record.fields.length}`,
    }
  }
  const cell: Cell = (column) =>
    (record.fields[table.headerKeys.indexOf(column)] ?? '').trim()
  const account = cell('account type').toUpperCase()
  if (account !== '' && account !== MAIN_ACCOUNT) return { leftOut: 'account' }
  const refusal = refusalOf(cell)
  if (refusal) return { error: refusal }
  const money = tryParse('', () => cashEffect(cell))
  const category = cell('category').toUpperCase()
  if (money === 0 && category !== 'CASH') return { leftOut: 'securities' }
  const result = readCashRow({
    cell: (field) => {
      if (field === 'date') return cell('date')
      return field === 'label' ? labelOf(cell) : ''
    },
    date: (text) => parseDateWithFormat(text, 'yyyy-mm-dd'),
    cents: () => 0,
    amountCents: (errors) => {
      if (money === undefined) errors.push('Invalid amount')
      return money
    },
    maxLabelLength: MAX_LABEL_LENGTH,
  })
  return 'row' in result && INVESTMENTS.includes(category)
    ? { row: { ...result.row, ownMove: true } }
    : result
}

/** Why a line is not read as it is written, or null. */
function refusalOf(cell: Cell): string | null {
  const category = cell('category').toUpperCase()
  if (!CATEGORIES.includes(category)) return 'Unrecognised category'
  if (cell('currency').toUpperCase() !== 'EUR' && hasMoney(cell)) {
    return 'Not in euros'
  }
  if (category === SECURITIES_ONLY && hasMoney(cell)) {
    return 'A delivery of securities with an amount'
  }
  if (category === 'CASH' && moneyCells(cell).length === 0) {
    return 'Missing amount'
  }
  const sign = TRADE_SIGN[cell('type').toUpperCase()]
  if (category === 'TRADING' && sign) {
    const amount = tryParse(cell('amount'), (text) => sumExactToCents([text]))
    if (amount !== undefined && amount * sign < 0) {
      return 'Amount sign does not match the type'
    }
  }
  return null
}

const moneyCells = (cell: Cell) =>
  [cell('amount'), cell('fee'), cell('tax')].filter((text) => text !== '')

const cashEffect = (cell: Cell) => sumExactToCents(moneyCells(cell))

/** Whether a money cell holds more than zeros. */
const hasMoney = (cell: Cell) =>
  moneyCells(cell).some((text) => /[^0.,+\-\s]/.test(text))

/**
 * The shop or security, the description and the other person, each once,
 * without any IBAN.
 */
function labelOf(cell: Cell): string {
  const iban = cell('counterparty iban')
  const bare = (text: string) =>
    (iban ? text.replaceAll(iban, '') : text)
      .replace(IBAN, '')
      .replace(/\(\s*\)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const description = bare(cell('description'))
  const isNew = (name: string) =>
    name !== '' && !description.toLowerCase().includes(name.toLowerCase())
  const [shop, person] = [cell('name'), cell('counterparty name')].map(bare)
  // The security first: every buy would else read as the same shop.
  const label = [
    ...(isNew(shop) ? [shop] : []),
    description,
    ...(isNew(person) && person !== shop ? [person] : []),
  ]
    .join(' ')
    .trim()
  return label
}

/** The cells shown on an unreadable line: never the IBAN's, nor a copy. */
function shownCells(table: CsvTable, record: CsvRecord) {
  const at = (key: Column) => {
    const index = table.headerKeys.indexOf(key)
    return index === -1 ? undefined : index
  }
  const hidden = new Set([
    at('counterparty iban'),
    at('payment reference'),
    at('transaction id'),
  ])
  const iban = record.fields[at('counterparty iban') ?? -1]?.trim()
  const fields = record.fields.map((field, i) => {
    if (hidden.has(i)) return ''
    return (iban ? field.replaceAll(iban, '') : field).replace(IBAN, '')
  })
  return issueCells(table.header.fields, fields, {
    date: at('date'),
    amount: at('amount'),
    label: at('description'),
  }).filter((_, i) => !hidden.has(i))
}

function knownColumns(table: CsvTable): Set<number> {
  const known: readonly string[] = [...REQUIRED, ...KNOWN]
  return new Set(
    table.headerKeys.flatMap((key, i) => (known.includes(key) ? [i] : [])),
  )
}

/** What was left out, in the words the preview shows. */
function leftOutNames(counts: {
  securities: number
  account: number
}): string[] {
  const lines = (n: number) => (n === 1 ? '1 ligne' : `${n} lignes`)
  return [
    ...(counts.securities > 0
      ? [`${lines(counts.securities)} de titres sans argent`]
      : []),
    ...(counts.account > 0
      ? [`${lines(counts.account)} d'un autre compte`]
      : []),
  ]
}
