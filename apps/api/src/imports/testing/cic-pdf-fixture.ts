import { makePdf, type PdfTextPiece } from './make-pdf'

/**
 * A synthetic CIC « Relevé et informations bancaires » PDF (#790), laid out
 * like the real one (columns, balances, labels on two lines, several
 * accounts, a table carried over to the next page, margin marks, footers),
 * with made-up accounts, labels and amounts. Never copy a real statement.
 */

export interface FixtureRow {
  /** `dd/mm/yyyy`. */
  date: string
  valueDate?: string
  /** One entry per printed line. */
  label: string[]
  /** Signed cents: negative in « Débit », positive in « Crédit ». */
  cents: number
  /** Printed instead of the amount (to break a line on purpose). */
  rawAmount?: string
}

export interface FixtureAccount {
  /** e.g. « C/C ZZ COMPTE TEST ». */
  title: string
  /** Made-up account number printed after « N° » (default all zeros). */
  number?: string
  /** Null: no opening balance printed (first statement of the account). */
  openingCents: number | null
  openingDate: string
  /** Null: computed from the rows. */
  closingCents?: number | null
  closingDate: string
  rows: FixtureRow[]
  /** Rows after which the table goes on, on the next page. */
  pageBreakAfter?: number
}

const SIZE = 7
const ROW_HEIGHT = 10.7

/** Helvetica widths (1/1000 em) of the characters the fixture prints. */
const WIDTHS: Record<string, number> = {
  ' ': 278,
  ',': 278,
  '.': 278,
  '/': 278,
  ':': 278,
  '-': 333,
  '*': 389,
  '(': 333,
  ')': 333,
  A: 667,
  B: 667,
  C: 722,
  D: 722,
  E: 667,
  F: 611,
  G: 778,
  H: 722,
  I: 278,
  J: 500,
  K: 667,
  L: 556,
  M: 833,
  N: 722,
  O: 778,
  P: 667,
  Q: 778,
  R: 722,
  S: 667,
  T: 611,
  U: 722,
  V: 667,
  W: 944,
  X: 667,
  Y: 667,
  Z: 611,
  a: 556,
  b: 556,
  c: 500,
  d: 556,
  e: 556,
  f: 278,
  g: 556,
  h: 556,
  i: 222,
  j: 222,
  k: 500,
  l: 222,
  m: 833,
  n: 556,
  o: 556,
  p: 556,
  q: 556,
  r: 333,
  s: 500,
  t: 278,
  u: 556,
  v: 500,
  w: 722,
  x: 500,
  y: 500,
  z: 500,
  é: 556,
  '°': 400,
}

function widthOf(text: string, size = SIZE): number {
  let units = 0
  for (const c of text) units += WIDTHS[c] ?? 556
  return (units * size) / 1000
}

/** `-123456` → `1.234,56` (CIC prints the sign as the column). */
export function cicAmount(cents: number): string {
  const abs = Math.abs(cents)
  const units = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${units},${String(abs % 100).padStart(2, '0')}`
}

/** The statement's PDF bytes. */
export function cicStatementPdf(accounts: FixtureAccount[]): Buffer {
  const pages: PdfTextPiece[][] = []
  let page: PdfTextPiece[] = []
  let shift = 0 // even pages are printed 10 points to the right
  let y = 0

  const text = (x: number, at: number, value: string, size = SIZE) =>
    page.push({ x: x + shift, y: at, text: value, size })
  const right = (edge: number, at: number, value: string) =>
    text(edge - widthOf(value), at, value)

  const debitHeader = { x: 409, text: 'Débit EUROS' }
  const creditHeader = { x: 480, text: 'Crédit EUROS' }
  const debitRight = debitHeader.x + widthOf(debitHeader.text)
  const creditRight = creditHeader.x + widthOf(creditHeader.text)

  const startPage = () => {
    page = []
    pages.push(page)
    shift = pages.length % 2 === 0 ? 10 : 0
    text(238, 69, 'CIC ZZ AGENCE TEST')
    text(48, 120, 'RELEVE ET INFORMATIONS BANCAIRES', 9)
    text(478, 120, 'Agence 00000')
    text(48, 134, '2 novembre 2026')
    // Footers and margin marks: never part of a table.
    text(-34, 541, '0')
    text(-34, 552, 'X')
    text(224, 774, 'Sous réserve des extournes ou annulations éventuelles')
    text(501, 777, `Page ${pages.length}`)
    y = 150
  }
  const tableHeader = (account: FixtureAccount) => {
    text(
      48,
      y,
      `${account.title} N° ${account.number ?? '00000000000'} en euros (GD)`,
    )
    text(48, (y += 12), 'TITULAIRE(S) : M ZZ TEST')
    y += 20
    text(63, y, 'Date')
    text(98, y, 'Date valeur')
    text(161, y, 'Opération')
    text(debitHeader.x, y, debitHeader.text)
    text(creditHeader.x, y, creditHeader.text)
    y += 18
  }
  const amount = (cents: number, raw: string | undefined) =>
    right(cents < 0 ? debitRight : creditRight, y, raw ?? cicAmount(cents))
  const balance = (prefix: string, date: string, cents: number) => {
    if (prefix) text(53, y, prefix)
    text(158, y, `SOLDE ${cents < 0 ? 'DEBITEUR' : 'CREDITEUR'} AU ${date}`)
    amount(cents, undefined)
    y += ROW_HEIGHT * 1.5
  }

  startPage()
  for (const account of accounts) {
    if (y > 600) startPage()
    tableHeader(account)
    if (account.openingCents !== null) {
      balance('', account.openingDate, account.openingCents)
    }
    account.rows.forEach((row, index) => {
      text(52, y, row.date)
      text(100, y, row.valueDate ?? row.date)
      text(148, y, row.label[0])
      amount(row.cents, row.rawAmount)
      for (const more of row.label.slice(1)) {
        y += ROW_HEIGHT
        text(148, y, more)
      }
      y += ROW_HEIGHT
      if (account.pageBreakAfter === index + 1) {
        text(460, 729, '<<Suite au verso>>')
        startPage()
        tableHeader(account)
      }
    })
    const closing =
      account.closingCents ??
      (account.openingCents ?? 0) +
        account.rows.reduce((sum, row) => sum + row.cents, 0)
    balance('Réf : 000', account.closingDate, closing)
    y += 30
  }
  // A block after the statements that must not be read as rows.
  text(
    48,
    (y += 10),
    'TOTAL MENSUEL DES FRAIS DEBITES SUR PRODUITS ET SERVICES BANCAIRES',
  )
  text(59, (y += 16), 'N° de compte')
  text(168, y, 'Libellé')
  text(479, y, 'Montant euros')
  text(60, (y += 16), '00000000000')
  text(125, y, 'TOTAL DES FRAIS EN OCT 2026')
  right(creditRight, y, '1,00')
  return makePdf(pages)
}
