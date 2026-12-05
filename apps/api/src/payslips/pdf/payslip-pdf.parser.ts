import type { PdfLine, PdfPage } from '#/imports/pdf/pdf-text'
import { parseFrenchDate } from '#/imports/parsers/cic-csv.parser'

/**
 * Reads the owner's payslip PDF (#792): the « bulletin clarifié » layout
 * whose first line is a hidden index « <file>##BULLETIN##MM-YYYY##… » (as
 * printed by Silae-like payroll software), a « BULLETIN DE SALAIRE » with its
 * « Salaire brut », « Net à payer avant impôt sur le revenu », « Impôt sur le
 * revenu prélevé à la source - PAS », « Net payé » lines, the « Mensuel » row
 * under « Net imposable », and « Paiement le dd/mm/yyyy ».
 *
 * Amounts are read into cents without floats (« 2 651.52 »). A field that is
 * missing refuses the file: nothing is guessed. Whether the sums add up is
 * the payslip preview's job (`net_does_not_add_up`).
 *
 * Messages name the missing field only, never the file's text or amounts.
 */

/** Thrown when a payslip of this layout cannot be read whole. */
export class PayslipPdfFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PayslipPdfFormatError'
  }
}

/** A payslip as read on the PDF, in the payslip API's shape. */
export interface PayslipReading {
  /** `YYYY-MM`. */
  payMonth: string
  employer: string
  grossCents: number
  netBeforeTaxCents: number
  incomeTaxCents: number
  netPaidCents: number
  netTaxableCents: number
  /** `YYYY-MM-DD`. */
  paidOn: string
}

/** The hidden index line; other documents of the file say SOLDECPT… */
const INDEX = /##BULLETIN##(\d{2})-(\d{4})##/
const TITLE = /^BULLETIN DE SALAIRE$/
/** « 2 651.52 », « 0.00 », « - 289.02 »: two decimals, spaces in thousands. */
const AMOUNT = /(?<![\d.])(\d{1,3}(?: \d{3})*)\.(\d{2})(?![\d.])/g
const PAID_ON = /Paiement le (\d{2}\/\d{2}\/\d{4})/

/** Pieces left of this belong to the employer's block (points). */
const LEFT_BLOCK = 60

/** Whether the PDF holds a payslip of this layout. */
export function isClarifiedPayslip(pages: PdfPage[]): boolean {
  return payslipPages(pages).length > 0
}

/**
 * Reads the payslip of the file. Its other documents (« reçu pour solde de
 * tout compte », « certificat de travail ») are skipped; two payslips of
 * different months in one file are refused.
 */
export function parsePayslipPdf(pages: PdfPage[]): PayslipReading {
  const found = payslipPages(pages)
  if (found.length === 0) {
    throw new PayslipPdfFormatError('Not a payslip of a known layout')
  }
  const months = new Set(found.map((page) => page.month))
  if (months.size > 1) {
    throw new PayslipPdfFormatError('The file holds several payslips')
  }
  const lines = found.flatMap((page) => page.page.lines)

  const netPaidCents = lastAmountOf(lines, 'Net payé', 'net paid')
  const printed = lines.find((line) => line.text.startsWith('Net payé :'))
  if (printed) {
    const again = lastAmount(printed.text)
    if (again !== null && again !== netPaidCents) {
      throw new PayslipPdfFormatError('The net paid is printed twice, differently')
    }
  }

  return {
    payMonth: found[0].month,
    employer: employerOf(found[0].page),
    grossCents: lastAmountOf(lines, 'Salaire brut', 'gross'),
    netBeforeTaxCents: lastAmountOf(
      lines,
      'Net à payer avant impôt sur le revenu',
      'net before tax',
    ),
    incomeTaxCents: lastAmountOf(
      lines,
      'Impôt sur le revenu prélevé à la source',
      'income tax',
    ),
    netPaidCents,
    netTaxableCents: netTaxableOf(lines),
    paidOn: paidOnOf(lines),
  }
}

interface PayslipPage {
  page: PdfPage
  /** `YYYY-MM`. */
  month: string
}

function payslipPages(pages: PdfPage[]): PayslipPage[] {
  const found: PayslipPage[] = []
  for (const page of pages) {
    const top = page.lines.slice(0, 5)
    const index = top
      .map((line) => INDEX.exec(line.text))
      .find((match) => match !== null)
    if (!index) continue
    if (!page.lines.some((line) => TITLE.test(line.text))) continue
    const month = Number(index[1])
    if (month < 1 || month > 12) continue
    found.push({ page, month: `${index[2]}-${index[1]}` })
  }
  return found
}

/**
 * The employer's name: the first line of the left block, above « Siret : ».
 */
function employerOf(page: PdfPage): string {
  const siret = page.lines.findIndex((line) => line.text.startsWith('Siret'))
  if (siret === -1) throw new PayslipPdfFormatError('Missing field: employer')
  const title = page.lines.findIndex((line) => TITLE.test(line.text))
  for (let i = Math.max(title + 1, 0); i < siret; i++) {
    if (!page.lines[i].items.some((item) => item.x < LEFT_BLOCK)) continue
    const name = page.lines[i].items
      .filter((item) => item.x < page.width / 2)
      .map((item) => item.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
    if (name !== '') return name
  }
  throw new PayslipPdfFormatError('Missing field: employer')
}

/** The last amount of the line that starts with `label`. */
function lastAmountOf(lines: PdfLine[], label: string, field: string): number {
  const line = lines.find(
    (candidate) =>
      candidate.text.startsWith(label) &&
      !candidate.text.startsWith(`${label} :`),
  )
  const cents = line ? lastAmount(line.text.slice(label.length)) : null
  if (cents === null) throw new PayslipPdfFormatError(`Missing field: ${field}`)
  return cents
}

function lastAmount(text: string): number | null {
  let last: number | null = null
  for (const match of text.matchAll(AMOUNT)) last = toCents(match)
  return last
}

/**
 * « Net imposable » of the month: the « Mensuel » row's amount that sits
 * under that header, between it and the next header.
 */
function netTaxableOf(lines: PdfLine[]): number {
  const missing = new PayslipPdfFormatError('Missing field: net taxable')
  const headerAt = lines.findIndex((line) => line.text.includes('Net imposable'))
  if (headerAt === -1) throw missing
  const header = lines[headerAt]
  const words = header.items.flatMap((item) => splitWords(item))
  const at = words.findIndex(
    (word, i) => word.text === 'Net' && words[i + 1]?.text === 'imposable',
  )
  if (at === -1) throw missing
  const left = words[at].x
  const right = words[at + 2]?.x ?? Number.POSITIVE_INFINITY
  const row = lines
    .slice(headerAt + 1, headerAt + 3)
    .find((line) => line.text.startsWith('Mensuel'))
  if (!row) throw missing
  const found = amountsWithX(row).filter(
    (amount) => amount.x >= left - 10 && amount.x < right - 5,
  )
  if (found.length !== 1) throw missing
  return found[0].cents
}

/** Each word of a piece, with an estimated x (pieces may hold several). */
function splitWords(item: { x: number; width: number; text: string }) {
  const perChar = item.text.length > 0 ? item.width / item.text.length : 0
  const words: { x: number; text: string }[] = []
  for (const match of item.text.matchAll(/\S+/g)) {
    words.push({ x: item.x + perChar * match.index, text: match[0] })
  }
  return words
}

/** The amounts of a line, each with the x where it starts. */
function amountsWithX(line: PdfLine): { x: number; cents: number }[] {
  let text = ''
  const starts: { offset: number; x: number; perChar: number }[] = []
  for (const item of line.items) {
    if (text !== '') text += ' '
    starts.push({
      offset: text.length,
      x: item.x,
      perChar: item.text.length > 0 ? item.width / item.text.length : 0,
    })
    text += item.text
  }
  const found: { x: number; cents: number }[] = []
  for (const match of text.matchAll(AMOUNT)) {
    const start = [...starts].reverse().find((s) => s.offset <= match.index)!
    found.push({
      x: start.x + start.perChar * (match.index - start.offset),
      cents: toCents(match),
    })
  }
  return found
}

function paidOnOf(lines: PdfLine[]): string {
  for (const line of lines) {
    const match = PAID_ON.exec(line.text)
    if (!match) continue
    try {
      return parseFrenchDate(match[1])
    } catch {
      break
    }
  }
  throw new PayslipPdfFormatError('Missing field: paid on')
}

function toCents(match: RegExpMatchArray): number {
  return Number(match[1].replace(/ /g, '')) * 100 + Number(match[2])
}
