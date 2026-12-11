import type { PdfLine, PdfPage, PdfTextItem } from '#/imports/pdf/pdf-text'

import { parseFrenchAmountToCents, parseFrenchDate } from './cic-csv.parser'
import type { ParseResult, ParsedRow } from './parsed-row'
import type { ParseIssue } from '#/common/files/parse-issue'

/**
 * Reads a CIC « Relevé et informations bancaires » PDF (#790): one statement
 * per account it holds (current account, livrets…), each a table « Date /
 * Date valeur / Opération / Débit EUROS / Crédit EUROS » between an opening
 * and a closing « SOLDE CREDITEUR|DEBITEUR AU dd/mm/yyyy », over one or more
 * pages. A label may run on the next line(s).
 *
 * Columns are found from the table's header on each page (the pages are not
 * aligned the same way). Amounts are read into cents without floats, and the
 * rows must add up from the opening to the closing balance, or the statement
 * is refused: a misread PDF is never imported.
 *
 * Messages never hold the file's text, amounts or account numbers.
 */

/** Thrown when the PDF is not a CIC statement or cannot be trusted. */
export class CicPdfFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'CicPdfFormatError'
  }
}

export type CicPdfAccountKind = 'checking' | 'savings'

/** One account's table in the statement. */
export interface CicPdfStatement {
  /** The account's kind, from its title (« C/C … », « LIVRET … »). */
  kind: CicPdfAccountKind
  /**
   * The account's number as printed (digits only, #793): matched against the
   * user's accounts by a keyed hash, never stored, logged or returned.
   */
  number: string
  /** Balance before the first row, signed cents; null when not printed. */
  openingBalanceCents: number | null
  /** Balance after the last row, signed cents; null when not printed. */
  closingBalanceCents: number | null
  rows: ParsedRow[]
  issues: ParseIssue[]
}

/** Header cells of the operations table, as printed. */
const HEADER = {
  date: 'Date',
  valueDate: 'Date valeur',
  label: 'Opération',
  debit: 'Débit EUROS',
  credit: 'Crédit EUROS',
} as const

/** An amount's right edge may sit this far (points) from its header's. */
const AMOUNT_EDGE_TOLERANCE = 12

/** A label's next line is at most this far (points) below the row. */
const CONTINUATION_GAP = 14

/** Pieces left of this are margin marks, never part of a table. */
const MARGIN = 30

const SECTION_TITLE = /^(.+?) N° ?(\d+) en euros/
const BALANCE =
  /^(?:Réf : \S+ )?SOLDE (CREDITEUR|DEBITEUR) AU (\d{2}\/\d{2}\/\d{4})/
const DATE = /^\d{2}\/\d{2}\/\d{4}$/
const AMOUNT = /^\d{1,3}(?:\.\d{3})*,\d{2}$/

/** Where the columns are on one page. */
interface Columns {
  dateX: number
  valueDateX: number
  labelX: number
  /** Left edge of the debit header: label pieces stop before it. */
  debitLeft: number
  debitRight: number
  creditRight: number
}

interface OpenStatement extends CicPdfStatement {
  title: string
}

/** Whether the pages look like a CIC statement. */
export function isCicPdfStatement(pages: PdfPage[]): boolean {
  const first = pages[0]?.lines.map((line) => line.text) ?? []
  return (
    first.some((text) => text.includes('RELEVE ET INFORMATIONS BANCAIRES')) &&
    pages.some((page) => page.lines.some((line) => findColumns(line) !== null))
  )
}

/** Every account statement of the PDF, in order. */
export function parseCicPdfStatements(pages: PdfPage[]): CicPdfStatement[] {
  const statements: OpenStatement[] = []
  let current: OpenStatement | null = null
  let columns: Columns | null = null
  let closed = true
  let lastRow: { row: ParsedRow; y: number } | null = null

  for (const page of pages) {
    columns = null
    lastRow = null
    for (const line of page.lines) {
      const items = line.items.filter((item) => item.x >= MARGIN)
      if (items.length === 0) continue
      const text = items.map((item) => item.text).join(' ')

      const title = SECTION_TITLE.exec(text)
      if (title) {
        const name = title[1].trim()
        // The same account carries on from the previous page.
        if (current && !closed && current.title === name) continue
        current = {
          title: name,
          kind: kindOf(name),
          number: title[2],
          openingBalanceCents: null,
          closingBalanceCents: null,
          rows: [],
          issues: [],
        }
        statements.push(current)
        closed = false
        columns = null
        lastRow = null
        continue
      }
      if (!current || closed) continue

      const found = findColumns(line)
      if (found) {
        columns = found
        lastRow = null
        continue
      }
      if (!columns) continue

      const balance = BALANCE.exec(text.trim())
      if (balance) {
        const cents = amountOf(items, columns)
        if (cents === null) {
          throw new CicPdfFormatError(
            'A balance of the statement is unreadable',
          )
        }
        if (
          current.rows.length === 0 &&
          current.issues.length === 0 &&
          current.openingBalanceCents === null
        ) {
          current.openingBalanceCents = cents
        } else {
          current.closingBalanceCents = cents
          closed = true
        }
        lastRow = null
        continue
      }

      const [first, second] = items
      if (
        first &&
        second &&
        DATE.test(first.text) &&
        DATE.test(second.text) &&
        near(first.x, columns.dateX, 20) &&
        near(second.x, columns.valueDateX, 20)
      ) {
        const lineNumber = current.rows.length + current.issues.length + 1
        const label = labelOf(items.slice(2), columns)
        const cents = amountOf(items, columns)
        const bookingDate = tryDate(first.text)
        const valueDate = tryDate(second.text)
        if (bookingDate === null || cents === null || label === '') {
          current.issues.push({
            lineNumber,
            message:
              bookingDate === null
                ? 'Invalid date'
                : cents === null
                  ? 'Missing or invalid amount'
                  : 'Missing label',
            draft: {
              bookingDate,
              valueDate,
              amountCents: cents,
              balanceAfterCents: null,
              rawLabel: label === '' ? null : label,
            },
          })
          lastRow = null
          continue
        }
        const row: ParsedRow = {
          lineNumber,
          bookingDate,
          valueDate,
          amountCents: cents,
          balanceAfterCents: null,
          rawLabel: label,
        }
        current.rows.push(row)
        lastRow = { row, y: line.y }
        continue
      }

      // The rest of the previous row's label.
      if (
        lastRow &&
        line.y - lastRow.y <= CONTINUATION_GAP &&
        first.x >= columns.labelX - 15 &&
        items.every((item) => item.x + item.width <= columns!.debitLeft)
      ) {
        const more = labelOf(items, columns)
        if (more !== '')
          lastRow.row.rawLabel = `${lastRow.row.rawLabel} ${more}`
        lastRow.y = line.y
        continue
      }
      lastRow = null
    }
  }

  if (statements.length === 0) {
    throw new CicPdfFormatError('No account statement found in the PDF')
  }
  return statements.map(({ title: _title, ...statement }) => {
    addBalances(statement)
    return statement
  })
}

/**
 * The statement of the account to import: the one at `index` when given
 * (#793, from `POST /imports/identify`), else the only one, or the only one
 * of the account's kind.
 */
export function parseCicPdf(
  pages: PdfPage[],
  accountKind: CicPdfAccountKind,
  index?: number,
): ParseResult & { number: string } {
  const statements = parseCicPdfStatements(pages)
  if (index !== undefined) {
    const statement = statements[index]
    if (!statement) {
      throw new CicPdfFormatError('This PDF has no statement at this index')
    }
    return {
      rows: statement.rows,
      issues: statement.issues,
      number: statement.number,
    }
  }
  const candidates =
    statements.length === 1
      ? statements
      : statements.filter((statement) => statement.kind === accountKind)
  if (candidates.length === 0) {
    throw new CicPdfFormatError(
      'This PDF holds no statement for this kind of account',
    )
  }
  if (candidates.length > 1) {
    throw new CicPdfFormatError(
      'This PDF holds several statements for this kind of account',
    )
  }
  const [statement] = candidates
  return {
    rows: statement.rows,
    issues: statement.issues,
    number: statement.number,
  }
}

/** Running balances from the opening one, checked against the closing one. */
function addBalances(statement: CicPdfStatement): void {
  if (statement.openingBalanceCents === null) return
  let balance = statement.openingBalanceCents
  for (const row of statement.rows) {
    balance += row.amountCents
    row.balanceAfterCents = balance
  }
  if (
    statement.issues.length === 0 &&
    statement.closingBalanceCents !== null &&
    balance !== statement.closingBalanceCents
  ) {
    throw new CicPdfFormatError(
      'The statement does not add up to its closing balance: a line was misread',
    )
  }
}

/** The table's columns, when the line is its header. */
function findColumns(line: PdfLine): Columns | null {
  const at = (text: string): PdfTextItem | undefined =>
    line.items.find((item) => item.text.trim() === text)
  const date = at(HEADER.date)
  const valueDate = at(HEADER.valueDate)
  const label = at(HEADER.label)
  const debit = at(HEADER.debit)
  const credit = at(HEADER.credit)
  if (!date || !valueDate || !label || !debit || !credit) return null
  return {
    dateX: date.x,
    valueDateX: valueDate.x,
    labelX: label.x,
    debitLeft: debit.x,
    debitRight: debit.x + debit.width,
    creditRight: credit.x + credit.width,
  }
}

/** The signed amount in the debit or credit column, or null. */
function amountOf(items: PdfTextItem[], columns: Columns): number | null {
  const amounts = items.filter((item) => AMOUNT.test(item.text.trim()))
  let found: number | null = null
  for (const item of amounts) {
    const right = item.x + item.width
    const sign = near(right, columns.debitRight, AMOUNT_EDGE_TOLERANCE)
      ? -1
      : near(right, columns.creditRight, AMOUNT_EDGE_TOLERANCE)
        ? 1
        : 0
    if (sign === 0) continue
    if (found !== null) return null // an amount in both columns
    const cents = tryAmount(item.text)
    if (cents === null) return null
    found = sign * cents
  }
  return found
}

/** The label pieces of a line: left of the amount columns. */
function labelOf(items: PdfTextItem[], columns: Columns): string {
  return items
    .filter(
      (item) =>
        item.x + item.width <= columns.debitLeft &&
        !AMOUNT.test(item.text.trim()),
    )
    .map((item) => item.text.trim())
    .filter((text) => text !== '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function kindOf(title: string): CicPdfAccountKind {
  return /\bLIVRET\b|\bLDD\b|\bPEL\b|\bCEL\b|EPARGNE/i.test(title)
    ? 'savings'
    : 'checking'
}

function tryDate(text: string): string | null {
  try {
    return parseFrenchDate(text)
  } catch {
    return null
  }
}

/** `1.234,56` → 123456 (the dot groups thousands). */
function tryAmount(text: string): number | null {
  try {
    return parseFrenchAmountToCents(text.trim().replace(/\./g, ' '))
  } catch {
    return null
  }
}

function near(a: number, b: number, tolerance: number): boolean {
  return Math.abs(a - b) <= tolerance
}
