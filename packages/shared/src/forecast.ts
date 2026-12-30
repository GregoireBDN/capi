/**
 * « Prévision fin de mois » in words, for the web page and the phone app:
 * the days it covers, the warning of a balance under the threshold, how far
 * the statements go, the expected items by day, the day-to-day estimate, and
 * the threshold as it is typed. The projection itself is the API's
 * (`ForecastDto`): it starts the day after `knownUntil`, never from today.
 */

import { signedCents, splitSignedCents } from './amounts'
import type { AmountSign } from './amounts'
import { formatCents, formatWholeEuros } from './money'
import { formatDayMonth, formatShortDay } from './recurring'

/** A bank account fed by bank exports, not archived: one a forecast projects. */
export const isProjectedAccount = (account: {
  type: string
  balanceOnly: boolean
  archivedAt: string | null
}) =>
  (account.type === 'checking' || account.type === 'savings') &&
  !account.balanceOnly &&
  account.archivedAt === null

/** Under the page's title: « Du mar. 16 déc. au jeu. 31 déc. ». */
export const forecastSpan = (forecast: {
  projectedFrom: string
  monthEnd: string
}) =>
  `Du ${formatShortDay(forecast.projectedFrom)} au ${formatShortDay(forecast.monthEnd)}`

/** The big figure's label: « Fin de mois », or the day touched on the curve. */
export const figureLabel = (date: string, last: boolean) =>
  last ? 'Fin de mois' : formatShortDay(date)

/** The warning of a projection under the threshold; null when it stays above. */
export function belowThresholdWords(forecast: {
  thresholdCents: number
  belowThreshold: { date: string } | null
  lowest: { date: string; balanceCents: number }
}): { title: string; note: string } | null {
  const below = forecast.belowThreshold
  if (!below) return null
  return {
    title: `Solde sous ${formatCents(forecast.thresholdCents)} le ${formatShortDay(below.date)}`,
    note: `Point bas prévu : ${formatCents(forecast.lowest.balanceCents)} le ${formatShortDay(forecast.lowest.date)}`,
  }
}

/**
 * The data stops more than `staleAfterDays` before today (#215): the
 * forecast is only indicative. One short line, how far the statements go
 * (« Relevés au 20 déc. »); `note` is for screen readers.
 */
export const staleWords = (forecast: {
  knownUntil: string | null
  today: string
}) => ({
  title: forecast.knownUntil
    ? `Relevés au ${formatDayMonth(forecast.knownUntil, forecast.today)}`
    : 'Aucun relevé',
  note: 'Prévision indicative',
})

/** « solde connu au …, prévision à partir du … » (#215), heard on the curve. */
export function knownBalanceNote(forecast: {
  knownUntil: string | null
  startingBalanceDate: string | null
  projectedFrom: string
}): string {
  const known = forecast.knownUntil ?? forecast.startingBalanceDate
  const from = `prévision à partir du ${formatShortDay(forecast.projectedFrom)}`
  return known ? `solde connu au ${formatShortDay(known)}, ${from}` : from
}

/** What these rules read of an expected item (`ForecastItemDto`). */
export interface ForecastItem {
  recurringItemId: string
  date: string
  expectedDate: string
}

/**
 * The expected items by day, in order, each day under its date alone (the
 * owner, 2026-12-30: « il y a 9 jours » beside it was too much).
 */
export function itemsByDay<TItem extends ForecastItem>(forecast: {
  items: readonly TItem[]
}) {
  const days = new Map<string, TItem[]>()
  for (const item of forecast.items)
    days.set(item.date, [...(days.get(item.date) ?? []), item])
  return [...days].map(([date, items]) => ({
    date,
    day: formatShortDay(date),
    items,
  }))
}

export const itemKey = (item: ForecastItem) =>
  `${item.recurringItemId}-${item.expectedDate}`

/** Its date has passed: still awaited, not imported yet. Null when on time. */
export const lateNote = (item: ForecastItem) =>
  item.expectedDate === item.date
    ? null
    : `Prévu le ${formatShortDay(item.expectedDate)}`

/** The day-to-day estimate's row; null when nothing is estimated. */
export function estimateWords(
  estimate: {
    days: number
    dailyCents: number
    totalCents: number
    basedOnFrom: string
    basedOnTo: string
  } | null,
) {
  if (!estimate || estimate.days <= 0) return null
  return {
    title: 'Au quotidien',
    note: `~ ${formatWholeEuros(estimate.dailyCents)} par jour`,
    basedOn: `D’après vos dépenses du ${formatShortDay(estimate.basedOnFrom)} au ${formatShortDay(estimate.basedOnTo)}`,
    totalCents: estimate.totalCents,
  }
}

// The threshold ---------------------------------------------------------------

/** The API's bound: ±1 000 000 000 €. */
export const THRESHOLD_LIMIT = 100_000_000_000

export const DEFAULT_THRESHOLD_CENTS = 0

/** A threshold kept on the device, read back: 0 € when it is not one. */
export function storedThreshold(text: string | null): number {
  const value = Number(text)
  return text !== null &&
    text !== '' &&
    Number.isSafeInteger(value) &&
    Math.abs(value) <= THRESHOLD_LIMIT
    ? value
    : DEFAULT_THRESHOLD_CENTS
}

/**
 * The threshold typed unsigned with its sign (#326): « 150 » and `in` →
 * 15000, « 200,50 » and `out` → -20050 (an overdraft allowance). Null when
 * invalid.
 */
export function parseThreshold(
  amount: string,
  sign: AmountSign,
): number | null {
  const cents = signedCents(amount, sign)
  if (cents === null || Math.abs(cents) > THRESHOLD_LIMIT) return null
  return cents
}

/** The threshold as the field shows it: unsigned, with its sign. */
export const thresholdToInput = (cents: number) => splitSignedCents(cents)

export const THRESHOLD_ERROR = 'Montant invalide (ex. 200 ou 150,50)'
