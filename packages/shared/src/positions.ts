/**
 * The lines of a PEA or a compte-titres (#413, #414, ADR 0006), a PEA's own
 * facts and a dividend, for the web and the phone. Amounts are integer
 * cents, days `YYYY-MM-DD` strings, quantities and prices exact decimal
 * text.
 */

import { formatAge } from './account-page'
import { parseAmountToCents } from './amounts'
import { parsePriceInput, parseQuantityInput } from './crypto-format'
import { addMonths, daysBetween } from './days'
import { formatCalendarDate } from './money'
import { formatShortDay } from './period'
import { plural } from './plural'

/** What the rules read of a line. */
export interface PositionLine {
  isin: string
  name: string
  ticker: string | null
  valueCents: number | null
  costCents: number | null
  gainCents: number | null
}

/** What the rules read of an account's lines. */
export interface Positions {
  asOf: string | null
  cashCents: number
  lines: readonly PositionLine[]
  totals: { pricedValueCents: number; withoutPriceCount: number }
}

/** « 70,7 % » of the value. */
export function lineShare(cents: number, totalCents: number): string {
  if (totalCents <= 0) return '—'
  const tenths = Math.round((cents / totalCents) * 1000)
  return `${(tenths / 10).toLocaleString('fr-FR')} %`
}

/** « ETF Monde (exemple) » → « ETF Monde »: no parenthesis in the rows. */
export function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '') || name
}

/** The ticker, else the first letters of the name's words (4 at most). */
export function tickerOf(line: Pick<PositionLine, 'ticker' | 'name'>): string {
  if (line.ticker) return line.ticker.slice(0, 4).toUpperCase()
  const words = shortName(line.name)
    .split(/\s+/)
    .filter((word) => word && !/^etf$/i.test(word))
  const letters =
    words.length > 1
      ? words.map((word) => word[0]).join('')
      : (words[0] ?? line.name).slice(0, 4)
  return letters.slice(0, 4).toUpperCase()
}

/** « 3 lignes · au 31 oct. », « 3 lignes · 1 sans cours ». */
export function linesStatus(data: Positions): string | undefined {
  if (data.lines.length === 0) return undefined
  const count = `${data.lines.length} ligne${data.lines.length > 1 ? 's' : ''}`
  const missing = data.totals.withoutPriceCount
  if (missing > 0) {
    return `${count} · ${missing} sans cours`
  }
  return data.asOf ? `${count} · au ${formatShortDay(data.asOf)}` : count
}

/** A line's result over its cost, or null when either is unknown. */
export function lineRate(
  line: Pick<PositionLine, 'gainCents' | 'costCents'>,
): number | null {
  return line.gainCents !== null && line.costCents
    ? line.gainCents / line.costCents
    : null
}

/** One part of the value's bar: a priced line, or the cash last. */
export interface SplitPart {
  key: string
  label: string
  cents: number
  /** The line's place among all the lines (its colour); null for the cash. */
  index: number | null
}

/** The value as its priced lines, largest first as given, then the cash. */
export function linesSplit(data: Positions): SplitPart[] {
  if (data.totals.pricedValueCents <= 0) return []
  const parts: SplitPart[] = []
  data.lines.forEach((line, index) => {
    if (line.valueCents !== null)
      parts.push({
        key: line.isin,
        label: shortName(line.name),
        cents: line.valueCents,
        index,
      })
  })
  if (data.cashCents > 0)
    parts.push({
      key: 'cash',
      label: 'Liquidités',
      cents: data.cashCents,
      index: null,
    })
  return parts
}

/** « Répartition : ETF Monde 70,7 %, Liquidités 2 % », for a screen reader. */
export function splitLabel(parts: readonly SplitPart[], totalCents: number) {
  return `Répartition : ${parts
    .map((part) => `${part.label} ${lineShare(part.cents, totalCents)}`)
    .join(', ')}`
}

/** `Valeur du 5 août 2026, il y a 92 jours`. */
export function valueAgeText(date: string, days: number): string {
  return `Valeur du ${formatCalendarDate(date)}, ${formatAge(days)}`
}

// ----- A PEA's own facts (ADR 0006 § 7) -----

/** What can be paid into a PEA (its ceiling); the app says « Investi ». */
export const PEA_CEILING_CENTS = 15_000_000

/** The day a PEA is 5 years old: from then on, withdrawals keep it open. */
export function fiveYearsOn(openedOn: string): string {
  return addMonths(openedOn, 60)
}

/** The share of the 5 years gone on `today`, 0 to 1. */
export function timeElapsed(opened: string, mark: string, today: string) {
  const total = daysBetween(opened, mark)
  if (total <= 0) return 1
  return Math.min(1, Math.max(0, daysBetween(opened, today) / total))
}

/** « Encore 1 an et 4 mois », « Encore 12 jours », « Atteints ». */
export function timeLeftText(today: string, mark: string): string {
  if (mark <= today) return 'Atteints'
  let months =
    (Number(mark.slice(0, 4)) - Number(today.slice(0, 4))) * 12 +
    Number(mark.slice(5, 7)) -
    Number(today.slice(5, 7))
  if (Number(mark.slice(8, 10)) < Number(today.slice(8, 10))) months -= 1
  if (months <= 0) {
    const days = daysBetween(today, mark)
    return `Encore ${days} jour${days > 1 ? 's' : ''}`
  }
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts = [
    years > 0 && `${years} an${years > 1 ? 's' : ''}`,
    rest > 0 && `${rest} mois`,
  ].filter(Boolean)
  return `Encore ${parts.join(' et ')}`
}

/** The share of the ceiling an invested amount fills, 0 to 1. */
export const ceilingShare = (investedCents: number): number =>
  Math.min(1, Math.max(0, investedCents / PEA_CEILING_CENTS))

// ----- ISIN -----

const ISIN_FORMAT = /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/

/** Upper case, spaces and dashes dropped. */
export function normalizeIsin(text: string): string {
  return text.replace(/[\s-]/g, '').toUpperCase()
}

function checkDigit(body: string): number {
  let digits = ''
  for (const char of body) {
    digits += /\d/.test(char) ? char : String(char.charCodeAt(0) - 55)
  }
  let total = 0
  let double = true
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i])
    if (double) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    total += digit
    double = !double
  }
  return (10 - (total % 10)) % 10
}

/**
 * Whether `isin` (normalized) is a well-formed ISIN, the API's rule
 * (`positions/isin.ts`, and the database's `isin_is_valid`): 2 letters, 9
 * letters or digits and a check digit, letters counting as A = 10 … Z = 35
 * in a Luhn sum.
 */
export function isValidIsin(isin: string): boolean {
  return (
    ISIN_FORMAT.test(isin) && checkDigit(isin.slice(0, 11)) === Number(isin[11])
  )
}

// ----- A line typed by hand -----

export interface LineFormValues {
  isin: string
  name: string
  quantity: string
  unitCost: string
}

export type LineFormErrors = Partial<Record<keyof LineFormValues, string>>

/**
 * Field errors of the line editor; empty when it can be saved. A security
 * the owner named before (`knownName`) needs no name again.
 */
export function lineErrors(
  values: LineFormValues,
  knownName: string | null,
): LineFormErrors {
  const errors: LineFormErrors = {}
  const isin = normalizeIsin(values.isin)
  if (isin === '') errors.isin = 'Indiquez l’ISIN'
  else if (!isValidIsin(isin))
    errors.isin = 'ISIN invalide : 12 caractères, dont la clé à la fin'
  if (values.name.trim() === '' && knownName === null)
    errors.name = 'Indiquez le nom de la ligne'
  const quantity = parseQuantityInput(values.quantity)
  if (values.quantity.trim() === '') errors.quantity = 'Indiquez la quantité'
  else if (quantity === null || !/[1-9]/.test(quantity))
    errors.quantity = 'Quantité invalide (ex. 12 ou 3,5)'
  if (
    values.unitCost.trim() !== '' &&
    parsePriceInput(values.unitCost) === null
  )
    errors.unitCost = 'PRU invalide (ex. 412,52)'
  return errors
}

/** What the API takes of a line that has no error. */
export function lineBody(values: LineFormValues) {
  return {
    name: values.name.trim() === '' ? undefined : values.name.trim(),
    quantity: parseQuantityInput(values.quantity)!,
    unitCostEur:
      values.unitCost.trim() === '' ? null : parsePriceInput(values.unitCost),
  }
}

/** The typed price as an exact decimal string, null unless above zero. */
export function readPrice(text: string): string | null {
  const price = parsePriceInput(text)
  return price !== null && /[1-9]/.test(price) ? price : null
}

// ----- Dividends (#414) -----

export interface DividendErrors {
  paidOn?: string
  amount?: string
}

/** Field errors of the dividend editor; empty when it can be saved. */
export function dividendErrors(
  values: { paidOn: string; amount: string },
  today: string,
): DividendErrors {
  const errors: DividendErrors = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.paidOn))
    errors.paidOn = 'Indiquez une date'
  else if (values.paidOn > today)
    errors.paidOn = 'La date ne peut pas être dans le futur'
  const cents = parseAmountToCents(values.amount)
  if (values.amount.trim() === '') errors.amount = 'Indiquez le montant'
  else if (cents === null) errors.amount = 'Montant invalide (ex. 12,34)'
  else if (cents <= 0) errors.amount = 'Le montant doit être positif'
  return errors
}

/** « 4 · dernier le 19 oct. », « aucun ». */
export function dividendsSummary(
  dividends: readonly { paidOn: string }[],
  year: string,
): string {
  const latest = dividends.at(0)
  return latest
    ? `${dividends.length} · dernier le ${formatShortDay(latest.paidOn, year)}`
    : 'aucun'
}

// ----- Statements -----

/**
 * Who wrote a statement of the lines: « lu par Claude » for one an
 * assistant sent (`mcp`), « importé » while « Assistant IA » is off (#1053),
 * never a trace of AI then; else « saisi ».
 */
export function statementSource(source: string, assistant: boolean): string {
  if (source !== 'mcp') return 'saisi'
  return assistant ? 'lu par Claude' : 'importé'
}

/** « 3 lignes · saisi ». */
export function statementWords(
  statement: { lineCount: number; source: string },
  assistant: boolean,
): string {
  return `${plural(statement.lineCount, 'ligne', 'lignes')} · ${statementSource(statement.source, assistant)}`
}
