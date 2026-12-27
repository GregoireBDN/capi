import type { YearAheadDto, YearAheadMonthDto } from '../api/types.js'
import { euros, frenchDate, frenchMonth, thirdParty } from '../format.js'

/**
 * « L'année qui vient » (#1250, #1571): the prepaid renewals of the 12
 * months after the current one, as `GET /api/recurring/year-ahead` gives
 * them (the shared `yearAhead` rule, run by the API). Nothing is summed here.
 */

function monthLine(month: YearAheadMonthDto): string {
  const charges = month.charges.map(
    (c) =>
      `${frenchDate(c.date)} ${thirdParty(c.name)} ${euros(c.amountCents)} (pour ${c.termMonths} mois, ${c.accountName})`,
  )
  return `- ${frenchMonth(month.month)} : ${euros(month.totalCents)} · ${charges.join(' ; ')}`
}

export function yearAheadLines(year: YearAheadDto): string[] {
  const first = year.months[0]
  const last = year.months[year.months.length - 1]
  if (!first || !last) return []
  const due = year.months.filter((m) => m.charges.length > 0)
  const rest =
    year.restOfMonthCents > 0
      ? [
          `Encore à renouveler ce mois-ci, hors de ce total : ${euros(year.restOfMonthCents)}.`,
        ]
      : []
  if (due.length === 0)
    return [
      '',
      `L'année qui vient (${frenchMonth(first.month)} à ${frenchMonth(last.month)}) : aucun renouvellement de prépayé.`,
      ...rest,
    ]
  return [
    '',
    `L'année qui vient (${frenchMonth(first.month)} à ${frenchMonth(last.month)}), renouvellements des prépayés (trimestriels, annuels), ma part : ${euros(year.totalCents)} en tout. Les mois absents n'en ont aucun.`,
    ...due.map(monthLine),
    ...rest,
  ]
}
