import type { ImportSummaryDto } from '#/api'
import { monthOf, shiftMonth } from '@capi/shared/calendar'
import { DAY_MS } from '@capi/shared/durations'

/**
 * One month of an account's strip on Relevés (#540):
 * - `full`: its days are in committed imports (a few days at an edge apart);
 * - `partial`: some of its days are;
 * - `gap`: none, while an earlier month is: a statement is missing;
 * - `before`: none, before the account's first import (nothing to miss);
 * - `current`: the current month with nothing yet (not missing yet).
 */
export type MonthCoverage = 'full' | 'partial' | 'gap' | 'before' | 'current'

export interface CoverageMonth {
  /** `YYYY-MM`. */
  month: string
  coverage: MonthCoverage
}

/** Days a statement may leave out at its edges (no booking on the 1st). */
const EDGE_DAYS = 3
/** Two statements this close are one stretch (no missing statement). */
const JOIN_DAYS = 7

/** `YYYY-MM-DD` → days since the epoch, as a calendar day (no time zone). */
function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / DAY_MS
}

function monthBounds(month: string): [number, number] {
  const first = dayNumber(`${month}-01`)
  const last = dayNumber(`${shiftMonth(month, 1)}-01`) - 1
  return [first, last]
}

/** The committed periods as merged stretches of days, oldest first. */
function stretches(imports: readonly ImportSummaryDto[]): [number, number][] {
  const periods = imports
    .filter(
      (item) =>
        item.status === 'committed' && item.periodStart && item.periodEnd,
    )
    .map(
      (item) =>
        [dayNumber(item.periodStart!), dayNumber(item.periodEnd!)] as [
          number,
          number,
        ],
    )
    .sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const [start, end] of periods) {
    const last = merged.at(-1)
    if (last && start <= last[1] + JOIN_DAYS) last[1] = Math.max(last[1], end)
    else merged.push([start, end])
  }
  return merged
}

/**
 * The `count` months up to `today`'s, oldest first, each with how much of it
 * the account's committed imports cover. `today` is Europe/Paris's day.
 */
export function coverageMonths(
  imports: readonly ImportSummaryDto[],
  today: string,
  count = 12,
): CoverageMonth[] {
  const covered = stretches(imports)
  const firstDay = covered.at(0)?.[0]
  const thisMonth = monthOf(today)
  const todayNumber = dayNumber(today)
  return Array.from({ length: count }, (_, index) => {
    const month = shiftMonth(thisMonth, index - count + 1)
    const [first, monthLast] = monthBounds(month)
    const last = Math.min(monthLast, todayNumber)
    let days = 0
    for (const [start, end] of covered) {
      const from = Math.max(start, first)
      const to = Math.min(end, last)
      if (to >= from) days += to - from + 1
    }
    const length = last - first + 1
    let coverage: MonthCoverage
    if (month === thisMonth) {
      coverage = days === 0 ? 'current' : 'partial'
    } else if (days === 0) {
      coverage = firstDay === undefined || firstDay > last ? 'before' : 'gap'
    } else {
      coverage = days >= length - EDGE_DAYS ? 'full' : 'partial'
    }
    return { month, coverage }
  })
}
