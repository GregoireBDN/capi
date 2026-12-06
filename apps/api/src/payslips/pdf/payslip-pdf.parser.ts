import type { PdfLine, PdfPage } from '#/imports/pdf/pdf-text'
import { parseFrenchDate } from '#/imports/parsers/cic-csv.parser'
import {
  PAYSLIP_LINE_LABEL_MAX,
  PAYSLIP_LINES_MAX,
  type PayslipLineGroup,
} from '../payslip-lines'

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

/** One printed line of the payslip, with what it takes or gives. */
export interface PayslipLineReading {
  group: PayslipLineGroup
  label: string
  /** The employee's base (« Base »), or the employer's when only it. */
  baseCents: number | null
  /** « Taux » on the employee's side, an exact decimal string (`6.9000`). */
  employeeRate: string | null
  /** « A payer » positive, « A déduire » negative; null when none. */
  employeeCents: number | null
  employerRate: string | null
  /** « Charges patronales », negative for a relief. */
  employerCents: number | null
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
  /** Every line between the first pay line and the net before tax (#842). */
  lines: PayslipLineReading[]
  /** The withholding rate, `5.3000`; null when not printed. */
  incomeTaxRate: string | null
  /** « Ch. patronales » of the month (meal vouchers included). */
  employerChargesCents: number | null
  /** « Coût Global » of the month. */
  employerCostCents: number | null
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
      throw new PayslipPdfFormatError(
        'The net paid is printed twice, differently',
      )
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
    lines: payLinesOf(lines),
    incomeTaxRate: incomeTaxRateOf(lines),
    employerChargesCents: monthlyOf(lines, 'Ch.', 'patronales'),
    employerCostCents: monthlyOf(lines, 'Coût', 'Global'),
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
  const cents = monthlyOf(lines, 'Net', 'imposable')
  if (cents === null)
    throw new PayslipPdfFormatError('Missing field: net taxable')
  return cents
}

/**
 * The « Mensuel » row's amount under the header `first second` of the
 * « Jours · Brut · … » table, between it and the next header; null when
 * either is missing.
 */
function monthlyOf(
  lines: PdfLine[],
  first: string,
  second: string,
): number | null {
  const headerAt = lines.findIndex((line) =>
    line.text.includes(`${first} ${second}`),
  )
  if (headerAt === -1) return null
  const header = lines[headerAt]
  const words = header.items.flatMap((item) => splitWords(item))
  const at = words.findIndex(
    (word, i) => word.text === first && words[i + 1]?.text === second,
  )
  if (at === -1) return null
  const left = words[at].x
  const right = words[at + 2]?.x ?? Number.POSITIVE_INFINITY
  const row = lines
    .slice(headerAt + 1, headerAt + 3)
    .find((line) => line.text.startsWith('Mensuel'))
  if (!row) return null
  const found = amountsWithX(row).filter(
    (amount) => amount.x >= left - 10 && amount.x < right - 5,
  )
  return found.length === 1 ? found[0].cents : null
}

/* -------------------------------------------------------------------------- */
/* The lines (#842)                                                           */
/* -------------------------------------------------------------------------- */

/** « 13.0000 », « - 5.3000 »: a rate has four decimals. */
const RATE = /(?<![\d.])(-\s?)?(\d{1,3})\.(\d{4})(?![\d.])/g

/** A number of a line, with where it starts and ends. */
interface Cell {
  x: number
  right: number
  /** Where it starts in the line's text. */
  index: number
}

/** Each match of `pattern` in the line, with its span in points. */
function cellsOf(
  line: PdfLine,
  pattern: RegExp,
): (Cell & { match: RegExpMatchArray })[] {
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
  const at = (offset: number) => {
    const start = [...starts].reverse().find((s) => s.offset <= offset)!
    return start.x + start.perChar * (offset - start.offset)
  }
  return [...text.matchAll(pattern)].map((match) => ({
    match,
    index: match.index,
    x: at(match.index),
    right: at(match.index + match[0].length - 1) + 3,
  }))
}

/** The pay table's columns, from its header line. */
interface Columns {
  /** Right edges of the employee's base, deduction and payment. */
  base: number
  deduct: number
  pay: number
  /** Left edge of « Charges patronales »: the employer's side. */
  employer: number
}

function columnsOf(header: PdfLine): Columns | null {
  const words = header.items.flatMap((item) => {
    const perChar = item.text.length > 0 ? item.width / item.text.length : 0
    return [...item.text.matchAll(/\S+/g)].map((match) => ({
      text: match[0],
      x: item.x + perChar * match.index,
      right: item.x + perChar * (match.index + match[0].length),
    }))
  })
  const find = (text: string) => words.find((word) => word.text === text)
  const base = find('Base')
  const deduct = find('déduire')
  const pay = find('payer')
  const employer = find('Charges')
  if (!base || !deduct || !pay || !employer) return null
  return {
    base: base.right,
    deduct: deduct.right,
    pay: pay.right,
    employer: employer.x,
  }
}

const SECTIONS: [RegExp, PayslipLineGroup][] = [
  [/^Santé/, 'health'],
  [/^Accidents du travail/, 'health'],
  [/^Retraite/, 'retirement'],
  [/^Famille/, 'family'],
  [/^Assurance chômage/, 'unemployment'],
]

/** A line's own label decides before its section. */
const BY_LABEL: [RegExp, PayslipLineGroup][] = [
  [/^CSG|CRDS/, 'csg'],
  [/Complémentaire - Santé|Mutuelle|Frais de santé/i, 'mutual'],
  [/Exonération|Réduction générale|Allègement/i, 'relief'],
  [/Titres?[- ]restaurant|Tickets? restaurant/i, 'meal_vouchers'],
  [/^Famille/, 'family'],
  [/^Chômage|^APEC/, 'unemployment'],
  [/^Accidents du travail/, 'health'],
]

function groupOf(
  label: string,
  zone: 'pay' | 'contributions' | 'after',
  section: PayslipLineGroup,
): PayslipLineGroup {
  if (zone === 'pay') return 'pay'
  for (const [pattern, group] of BY_LABEL) if (pattern.test(label)) return group
  return zone === 'after' ? 'adjustments' : section
}

/**
 * The lines from the first pay line to « Net à payer avant impôt »: each
 * number is put in its column by where it sits under the header (amounts
 * are right-aligned, rates have four decimals). Section titles set the
 * group; « Salaire brut », the total and lines with no amount to pay,
 * deduct or charge (« Montant net social », « Réintégration fiscale ») are
 * left out. An unreadable table gives no lines, never a refusal: the five
 * figures above stand on their own.
 */
function payLinesOf(lines: PdfLine[]): PayslipLineReading[] {
  const headerAt = lines.findIndex(
    (line) =>
      line.text.includes('Eléments de paie') ||
      line.text.includes('Éléments de paie'),
  )
  if (headerAt === -1) return []
  const columns = columnsOf(lines[headerAt])
  if (!columns) return []
  const end = lines.findIndex((line) =>
    line.text.startsWith('Net à payer avant impôt'),
  )
  if (end === -1) return []
  const gross = lines.find((line) => line.text.startsWith('Salaire brut'))
  const labelX = gross?.items[0]?.x ?? lines[headerAt + 1]?.items[0]?.x
  if (labelX === undefined) return []

  const found: PayslipLineReading[] = []
  let zone: 'pay' | 'contributions' | 'after' = 'pay'
  let section: PayslipLineGroup = 'other_contributions'
  for (const line of lines.slice(headerAt + 1, end)) {
    // Printed in the margin (« Code de sécurité »), not a pay line.
    if (Math.abs(line.items[0].x - labelX) > 3) continue
    if (line.text.startsWith('Salaire brut')) {
      zone = 'contributions'
      continue
    }
    if (line.text.startsWith('Total des cotisations')) {
      zone = 'after'
      continue
    }
    const amounts = cellsOf(line, AMOUNT)
    const rates = cellsOf(line, RATE)
    const first = Math.min(
      ...[...amounts, ...rates].map((cell) => cell.index),
      line.text.length,
    )
    const label = line.text
      .slice(0, first)
      .replace(/[\s-]+$/, '')
      .trim()
    if (amounts.length === 0) {
      if (zone === 'contributions') {
        section =
          SECTIONS.find(([pattern]) => pattern.test(label))?.[1] ??
          'other_contributions'
      }
      continue
    }
    const signed = (cell: Cell & { match: RegExpMatchArray }) => {
      const cents = toCents(cell.match)
      return /-\s?$/.test(line.text.slice(0, cell.index)) ? -cents : cents
    }
    const rate = (cell: Cell & { match: RegExpMatchArray }) =>
      `${cell.match[2]}.${cell.match[3]}`
    const side = (cell: Cell) => cell.x >= columns.employer - 15
    const employeeAmounts = amounts.filter((cell) => !side(cell))
    const employerAmounts = amounts.filter(side)
    let baseCents: number | null = null
    let employeeCents: number | null = null
    for (const cell of employeeAmounts) {
      const distance = (edge: number) => Math.abs(cell.right - edge)
      const nearest = [
        ['base', distance(columns.base)],
        ['deduct', distance(columns.deduct)],
        ['pay', distance(columns.pay)],
      ].sort((a, b) => (a[1] as number) - (b[1] as number))[0][0]
      const cents = signed(cell)
      if (nearest === 'base') baseCents = cents
      else if (nearest === 'deduct')
        employeeCents = (employeeCents ?? 0) - cents
      else employeeCents = (employeeCents ?? 0) + cents
    }
    const employerCents =
      employerAmounts.length > 0 ? signed(employerAmounts.at(-1)!) : null
    if (baseCents === null && employerAmounts.length > 1) {
      baseCents = signed(employerAmounts[0])
    }
    if (employeeCents === null && employerCents === null) continue
    const employeeRate = rates.find((cell) => !side(cell))
    const employerRate = rates.find(side)
    found.push({
      group: groupOf(label, zone, section),
      label: label.slice(0, PAYSLIP_LINE_LABEL_MAX),
      baseCents,
      employeeRate: employeeRate ? rate(employeeRate) : null,
      employeeCents,
      employerRate: employerRate ? rate(employerRate) : null,
      employerCents,
    })
  }
  return found.slice(0, PAYSLIP_LINES_MAX)
}

/** The withholding rate of the « … prélevé à la source » line. */
function incomeTaxRateOf(lines: PdfLine[]): string | null {
  const line = lines.find((candidate) =>
    candidate.text.startsWith('Impôt sur le revenu prélevé à la source'),
  )
  if (!line) return null
  const [cell] = cellsOf(line, RATE)
  return cell ? `${cell.match[2]}.${cell.match[3]}` : null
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
