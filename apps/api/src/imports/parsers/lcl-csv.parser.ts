import {
  CsvFormatError,
  decodeCsv,
  SEVERAL_ACCOUNTS,
} from '#/imports/profiles/read-table'
import { readCsv } from '#/common/files/read-csv'
import type { ParseResult } from './parsed-row'
import {
  cellsOf,
  firstRecords,
  isAmount,
  isDate,
  lastCells,
  parseUnnamedCsv,
  UNNAMED_DELIMITER,
  type UnnamedLayout,
} from './unnamed-csv'

/**
 * The LCL export (#1653), as whatinmypocket.com describes it (« Exporter son
 * relevé LCL », read 2026-12-29), no real file seen:
 *
 *     05/10/2026;1034,56;01234 123456X
 *     04/10/2026;-52,40;Carte;;ACHAT CB MAGASIN
 *     30/09/2026;1100,00;01234 123456X
 *
 * No column names. A last line, and often a first one, gives a date, a
 * balance and the account's number; an operation is its date, its signed
 * amount, its type, the cheque's number if any, then its label, whose column
 * changes with the type. The separator and the empty cells are assumed.
 */
const LABEL_FROM = 4

const LAYOUT: UnnamedLayout = {
  accepts: isLclCsv,
  isOther: (cells) => accountOf(cells) !== null,
  width: 9,
  amountAt: 1,
  label: labelOf,
}

const HAS_LETTER = /\p{L}/u
/** « Carte », « Virement », « Prélèvement »…: a type is words only. */
const TYPE = /^\p{L}[\p{L} .'’-]*$/u
/** `01234 123456X`: digits, a letter or two, never words. */
const ACCOUNT_NUMBER = /^(?=(?:\D*\d){6})[\dA-Z ]+$/

/** The account's number when the line is a balance, else null. */
function accountOf(cells: string[]): string | null {
  if (!isDate(cells[0] ?? '') || !isAmount(cells[1] ?? '')) return null
  const rest = cells.slice(2).filter((cell) => cell !== '')
  return rest.length === 1 && ACCOUNT_NUMBER.test(rest[0]) ? rest[0] : null
}

function isOperation(cells: string[]): boolean {
  return (
    isDate(cells[0] ?? '') &&
    isAmount(cells[1] ?? '') &&
    TYPE.test(cells[2] ?? '')
  )
}

/**
 * The first cells of text side by side after the cheque's number; a cheque
 * has none: its type and its number.
 */
function labelOf(cells: string[]): { text: string; from: number[] } {
  const start = cells.findIndex(
    (c, i) => i >= LABEL_FROM - 1 && HAS_LETTER.test(c),
  )
  if (start === -1) {
    return {
      text: [cells[2], cells[3]].filter(Boolean).join(' '),
      from: [2, 3],
    }
  }
  const from = [start]
  if (HAS_LETTER.test(cells[start + 1] ?? '')) from.push(start + 1)
  return { text: from.map((i) => cells[i]).join(' '), from }
}

/** A balance on the last line, operations before it. */
export function isLclCsv(text: string): boolean {
  const account = accountOf(lastCells(text))
  if (account === null) return false
  const first = firstRecords(text, 2).map(cellsOf)
  const opening = accountOf(first[0])
  if (opening === null) return isOperation(first[0])
  // Nothing between the two balances: an empty period.
  return accountOf(first[1] ?? []) !== null || isOperation(first[1] ?? [])
}

/**
 * @throws {CsvFormatError} when the file is not in this layout, or holds
 *   several accounts one after the other.
 */
export function parseLclCsv(bytes: Buffer): ParseResult {
  const { text } = decodeCsv(bytes, null)
  const accounts = readCsv(text, UNNAMED_DELIMITER)
    .records.map((record) => accountOf(cellsOf(record)))
    .filter((account) => account !== null)
  if (new Set(accounts).size > 1) throw new CsvFormatError(SEVERAL_ACCOUNTS)
  return parseUnnamedCsv(bytes, LAYOUT)
}
