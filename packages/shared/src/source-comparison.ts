/**
 * An account beside its new source (#1526), for the web and the phone: the
 * step shown before a statement when a bank starts feeding an account that
 * already holds operations, or a file follows a bank. The API counts; here
 * are the totals and the words. Nothing is written from it.
 */

import { formatMonth } from './calendar'
import { formatCents } from './money'
import { plural } from './plural'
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

/** « opérations en commun », under their figure. */
export const inCommonWords = (count: number): string =>
  count > 1 ? 'opérations en commun' : 'opération en commun'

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

/** The months whose balance is known, and the balance in a word. */
export function balanceSummary<TMonth extends ComparedMonth>(
  months: readonly TMonth[],
): { months: TMonth[]; agrees: boolean; words: string } {
  const known = months.filter(({ balanceGapCents }) => balanceGapCents !== null)
  const off = known.filter(({ balanceGapCents }) => balanceGapCents !== 0)
  return {
    months: known,
    agrees: off.length === 0,
    words: off.length === 0 ? 'Juste' : plural(off.length, 'écart', 'écarts'),
  }
}

/** `2026-12` → "Décembre", with the year when it is not `thisYear`. */
export const comparedMonthName = (month: string, thisYear: string): string =>
  month.startsWith(thisYear)
    ? formatMonth(month).split(' ')[0]
    : formatMonth(month)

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
