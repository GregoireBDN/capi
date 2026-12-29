/**
 * An account beside its new source (#1526), for the web and the phone: the
 * step shown before a statement when a bank starts feeding an account that
 * already holds operations, or a file follows a bank. The API counts; here
 * are the totals and the words. Nothing is written from it.
 */

import { formatMonth, formatShortMonth } from './calendar'
import { formatCents } from './money'
import { formatShortDay } from './statements'

/** What the rules read of a month both sides cover. */
export interface ComparedMonth {
  month: string
  both: number
  onlyInSource: number
  onlyInCapi: number
  balanceGapCents: number | null
}

export type ComparisonCounts = Pick<
  ComparedMonth,
  'both' | 'onlyInSource' | 'onlyInCapi'
>

/** The three counts over every month. */
export const comparisonTotals = (
  months: readonly ComparedMonth[],
): ComparisonCounts =>
  months.reduce(
    (sum, month) => ({
      both: sum.both + month.both,
      onlyInSource: sum.onlyInSource + month.onlyInSource,
      onlyInCapi: sum.onlyInCapi + month.onlyInCapi,
    }),
    { both: 0, onlyInSource: 0, onlyInCapi: 0 },
  )

/** « 122 opérations en commun », said of the card. */
export const inCommonWords = (count: number): string =>
  `${count} ${count > 1 ? 'opérations' : 'opération'} en commun`

/**
 * The card's and the piles' colours, the same in both themes: Capi's blue for
 * what is common or added, amber (with ink on it) for what is worth a look,
 * navy for the balance.
 * Each is a gradient, from its first colour to its second.
 */
export const COMPARISON_FILLS = {
  common: { from: '#2f63e1', to: '#1b3a87', ink: '#ffffff' },
  added: { from: '#2f63e1', to: '#142d73', ink: '#ffffff' },
  check: { from: '#ffc654', to: '#f5a313', ink: '#3b2500' },
  balance: { from: '#2a4596', to: '#14224f', ink: '#ffffff' },
} as const

/** The months, oldest first, and how tall each one's column is, 0 to 1. */
export function monthColumns(
  months: readonly ComparedMonth[],
): { month: string; label: string; both: number; share: number }[] {
  const most = Math.max(1, ...months.map(({ both }) => both))
  return [...months].reverse().map(({ month, both }) => ({
    month,
    label: columnMonth(month),
    both,
    share: both / most,
  }))
}

/** `2026-10` → "Oct.", under a column. */
export function columnMonth(month: string): string {
  const [name] = formatShortMonth(month).split(' ')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** Who is in a pile, each once, the first ones: "Pain Dore, Du Parc". */
export const deckNames = (names: readonly string[], most = 3): string =>
  [...new Set(names)].slice(0, most).join(', ')

/** The new source's operations the statement will add, in the months compared. */
export function rowsToAdd<
  TRow extends { status: string; manualMatch: unknown; bookingDate: string },
>(rows: readonly TRow[], months: readonly ComparedMonth[]): TRow[] {
  const compared = new Set(months.map(({ month }) => month))
  return rows.filter(
    ({ status, manualMatch, bookingDate }) =>
      status === 'new' && !manualMatch && compared.has(bookingDate.slice(0, 7)),
  )
}

/** The months whose balance is known. */
export const monthsWithBalance = <TMonth extends ComparedMonth>(
  months: readonly TMonth[],
): TMonth[] => months.filter(({ balanceGapCents }) => balanceGapCents !== null)

/** `2026-12` → "Décembre", with the year when it is not `thisYear`. */
export const comparedMonthName = (month: string, thisYear: string): string =>
  month.startsWith(thisYear)
    ? formatMonth(month).split(' ')[0]
    : formatMonth(month)

/** The balance's pile: the months that are off, or that all agree. */
export function balanceDeck(
  months: readonly ComparedMonth[],
  thisYear: string,
): { off: number; title: string; line: string; label: string } {
  const off = months.filter(({ balanceGapCents }) => balanceGapCents)
  if (off.length === 0)
    return { off: 0, title: 'Solde', line: 'Juste', label: 'Solde, juste' }
  const title = off.length > 1 ? 'Écarts de solde' : 'Écart de solde'
  return {
    off: off.length,
    title,
    line: off.map(({ month }) => comparedMonthName(month, thisYear)).join(', '),
    label: `${title}, ${off.length}`,
  }
}

/** Whether a month's balance agrees, in a few words. */
export function balanceWords(gapCents: number): string {
  return gapCents === 0
    ? 'Juste'
    : `Écart de ${formatCents(Math.abs(gapCents))}`
}

const ORIGINS = {
  imported: null,
  typed: 'À la main',
  captured: 'Au téléphone',
} as const

/** "9 déc. · À la main", the day alone for an imported one. */
export function onlyInCapiLine(
  {
    bookingDate,
    origin,
  }: { bookingDate: string; origin: keyof typeof ORIGINS },
  thisYear: string,
): string {
  const day = formatShortDay(bookingDate, thisYear)
  const from = ORIGINS[origin]
  return from ? `${day} · ${from}` : day
}
