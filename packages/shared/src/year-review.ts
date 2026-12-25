/**
 * « Bilan de l'année » in words (#666), for the web page and the phone app:
 * how far the year goes and how it compares, a month of « Mois par mois »,
 * the category that grew the most, the cards after the categories. The
 * figures are the API's (`YearReviewDto`); nothing is computed here but a
 * difference between two of them.
 */

import { formatSignedWholeEuros, formatWholeEuros } from './money'
import { formatShortDay } from './period'

type Status = 'complete' | 'partial' | 'empty'

/** What these rules read of the year's period (`YearPeriodDto`). */
export interface YearPeriod {
  status: Status
  until: string | null
  previousYear: number
  previousUntil: string | null
}

const signed = (cents: number) =>
  `${cents >= 0 ? '+' : '−'}${formatWholeEuros(Math.abs(cents))}`

/** The year's two bars: money in and money out, both positive. */
export function yearGap(totals: { incomeCents: number; expenseCents: number }) {
  return {
    incomeCents: Math.max(totals.incomeCents, 0),
    expenseCents: Math.max(-totals.expenseCents, 0),
  }
}

/**
 * Under the bars: « Données jusqu’au 28 nov. · +1 200 € vs 2025 », how far
 * the data goes and what was kept against the year before.
 */
export function yearCompared(data: {
  period: YearPeriod
  totals: { savedCents: number }
  previous: { savedCents: number } | null
}): string {
  const { period, totals, previous } = data
  let words = 'L’année d’un coup d’œil'
  if (period.status === 'partial' && period.until)
    words = `Données jusqu’au ${formatShortDay(period.until)}`
  else if (period.status === 'complete') words = 'Année complète'
  if (!previous) return words
  const diff = totals.savedCents - previous.savedCents
  return `${words} · ${
    diff === 0
      ? `autant qu’en ${period.previousYear}`
      : `${signed(diff)} vs ${period.previousYear}`
  }`
}

const longName = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** What these rules read of a month of the year (`YearMonthDto`). */
export interface YearMonth {
  month: string
  status: Status
  throughDay: number | null
  savedCents: number
}

/**
 * A month of « Mois par mois » (#1272): what a reader hears, the amount
 * under its ring, how far the ring is filled, and whether it overspent.
 */
export function savedMonth(month: YearMonth) {
  const name = longName.format(new Date(`${month.month}-01T00:00:00Z`))
  if (month.status === 'empty')
    return {
      label: `${name} : pas encore de données`,
      empty: true as const,
    }
  const through =
    month.status === 'partial' ? `, jusqu’au ${month.throughDay}` : ''
  const verb = month.savedCents >= 0 ? 'économisé' : 'dépensé en plus'
  return {
    label: `${name}${through} : ${verb} ${formatWholeEuros(Math.abs(month.savedCents))}`,
    empty: false as const,
    amount: signed(month.savedCents),
    current: month.status === 'partial',
    value: Math.abs(month.savedCents),
    overspent: month.savedCents < 0,
  }
}

/** The value of a full ring: the month that kept or overspent the most. */
export const savedRingTotal = (months: readonly YearMonth[]) =>
  Math.max(1, ...months.map((month) => Math.abs(month.savedCents)))

/** Under the category that grew the most: « 320 € en 2025, au 28 nov. ». */
export function increaseNote(
  category: { previousSpentCents: number },
  period: YearPeriod,
): string {
  const sameDays =
    period.status === 'partial' && period.previousUntil
      ? `, au ${formatShortDay(period.previousUntil)}`
      : ''
  return `${formatWholeEuros(category.previousSpentCents)} en ${period.previousYear}${sameDays}`
}

export interface YearTile {
  key: 'net-worth' | 'recurring' | 'envelopes'
  label: string
  value: string
  note: string
  /** Only heard: what the note's figure is counted from. */
  noteHeard?: string
  /** The note is a gain (green) or a loss, else plain words. */
  tone?: 'good' | 'bad'
}

/**
 * « Et aussi »: one card per figure that has its own page, in order: the
 * net worth with its change since January, the subscriptions' yearly cost,
 * the envelopes that reached their target (while that module is on).
 */
export function yearTiles(
  data: {
    netWorth: {
      startCents: number | null
      endDate: string
      endCents: number | null
    }
    recurring: { yearlyCents: number; count: number } | null
    envelopes: { reachedCount: number; withTargetCount: number } | null
  },
  envelopesOn: boolean,
): YearTile[] {
  const { netWorth, recurring, envelopes } = data
  const tiles: YearTile[] = []
  if (netWorth.endCents !== null) {
    const delta =
      netWorth.startCents === null
        ? null
        : netWorth.endCents - netWorth.startCents
    tiles.push({
      key: 'net-worth',
      label: 'Patrimoine',
      value: formatWholeEuros(netWorth.endCents),
      ...(delta === null
        ? { note: `au ${formatShortDay(netWorth.endDate)}` }
        : {
            note: formatSignedWholeEuros(delta),
            noteHeard: 'depuis janv.',
            tone: delta >= 0 ? 'good' : 'bad',
          }),
    })
  }
  if (recurring && recurring.count > 0)
    tiles.push({
      key: 'recurring',
      label: 'Abonnements',
      value: formatWholeEuros(recurring.yearlyCents),
      note: 'par an',
    })
  if (envelopesOn && envelopes && envelopes.withTargetCount > 0)
    tiles.push({
      key: 'envelopes',
      label: 'Enveloppes',
      value: `${envelopes.reachedCount} sur ${envelopes.withTargetCount}`,
      note: 'atteintes',
    })
  return tiles
}
