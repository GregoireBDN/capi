/**
 * An account beside its new source (#1526), for the web and the phone: the
 * step shown before a statement when a bank starts feeding an account that
 * already holds operations, or a file follows a bank. The API counts; here
 * are the totals and the words. Nothing is written from it.
 */

import { formatMonth } from './calendar'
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

/** The names of the three counts; the new source by the bank's name. */
export const comparisonNames = (detail: {
  source: string
  fileName: string
}): Record<keyof ComparisonCounts, string> => ({
  onlyInSource:
    detail.source === 'bank_connection'
      ? `Que chez ${detail.fileName}`
      : 'Que dans le fichier',
  both: 'Les deux',
  onlyInCapi: 'Que dans Capi',
})

/** The three counts read aloud, for a drawing or a bar. */
export const comparisonSpoken = (
  counts: ComparisonCounts,
  names: Record<keyof ComparisonCounts, string>,
): string =>
  `${names.onlyInSource} : ${counts.onlyInSource}, les deux : ${counts.both}, que dans Capi : ${counts.onlyInCapi}`

/** `2026-12` → "Décembre", with the year when it is not `thisYear`. */
export const comparedMonthName = (month: string, thisYear: string): string =>
  month.startsWith(thisYear)
    ? formatMonth(month).split(' ')[0]
    : formatMonth(month)

/** Whether the balance agrees, in a few words; null when none is known. */
export function balanceWords(gapCents: number | null): string | null {
  if (gapCents === null) return null
  return gapCents === 0
    ? 'Solde juste'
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
