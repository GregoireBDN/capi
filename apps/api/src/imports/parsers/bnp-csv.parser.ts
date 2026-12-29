import type { ParseResult } from './parsed-row'
import {
  cellsOf,
  firstRecords,
  isAmount,
  isDate,
  parseUnnamedCsv,
  type UnnamedLayout,
} from './unnamed-csv'

/**
 * The BNP Paribas export « Excel (.csv, séparateur « ; ») » (#1653), as
 * OpenFlyers describes it (doc4-fr.openflyers.com, « CSV BNP particulier »,
 * read 2026-12-29), no real file seen:
 *
 *     Compte à vue;TITULAIRE;****1234;08/02/2019;;1 025.61
 *     05/02/2019;SDD;PRLV SEPA;FOURNISSEUR ECH/050119;-40.71
 *
 * The first line is the account and its balance, then five cells without
 * names: date, code, short label, label, signed amount. A version of the
 * export that names its columns below that line is mapped like any other
 * bank's (`headerBelowTop`).
 */
const LAYOUT: UnnamedLayout = {
  accepts: isBnpCsv,
  isOther: isAccountLine,
  width: 5,
  amountAt: 4,
  // « PRLV SEPA » then who: together, they read like the other banks' labels.
  label: (cells) => {
    const [short = '', long = ''] = [cells[2], cells[3]]
    if (long === '') return { text: short, from: [2, 3] }
    return {
      text: long.startsWith(short) ? long : `${short} ${long}`,
      from: [2, 3],
    }
  },
}

/** `****1234`: the account's number, its end only. */
const MASKED_NUMBER = /^[*x]{2,}\s?\d{2,}$/i

/** Account, holder, masked number, date and balance: no operation. */
function isAccountLine(cells: string[]): boolean {
  const masked = cells.findIndex((cell) => MASKED_NUMBER.test(cell))
  return (
    masked > 0 &&
    !isDate(cells[0]) &&
    isDate(cells[masked + 1] ?? '') &&
    cells.length > masked + 2 &&
    isAmount(cells[cells.length - 1])
  )
}

function isOperation(cells: string[]): boolean {
  return cells.length === 5 && isDate(cells[0]) && isAmount(cells[4])
}

/** The account's line, then an operation's (or nothing). */
export function isBnpCsv(text: string): boolean {
  const [account, operation] = firstRecords(text, 2).map(cellsOf)
  return (
    account !== undefined &&
    isAccountLine(account) &&
    (operation === undefined || isOperation(operation))
  )
}

/** @throws {CsvFormatError} when the file is not in this layout. */
export function parseBnpCsv(bytes: Buffer): ParseResult {
  return parseUnnamedCsv(bytes, LAYOUT)
}
