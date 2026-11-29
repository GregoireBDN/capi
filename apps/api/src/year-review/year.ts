/**
 * How far a year's figures go, and what they are compared with (#666).
 *
 * The year version of `coverage/period.ts`: statements are imported by hand,
 * so the current year (and its current month) is often partial. A year is
 * `complete` when the data reaches 31 December, `partial` when it stops
 * inside it (known up to `until`), `empty` when it stops before it. A partial
 * year is compared **like for like**: the year before up to the same day
 * (`previousUntil`), never as a whole.
 *
 * Days are `YYYY-MM-DD` strings, never shifted through a time zone.
 */

import { PERIOD_STATUSES, type PeriodStatus } from '#/coverage/period'
import { monthEnd } from '#/dashboard/calendar'

export { PERIOD_STATUSES }

/** `YYYY`, from 2000 to 2099. */
export const YEAR_PATTERN = /^20\d{2}$/

export interface YearPeriod {
  year: number
  /** Latest day with data overall, capped at today; null when none. */
  dataUntil: string | null
  status: PeriodStatus
  /** Last day of the year the figures go up to; null when `empty`. */
  until: string | null
  previousYear: number
  /**
   * Last day of the previous year taken in the comparison: the same day when
   * partial (28 February for a 29th), 31 December when complete, null when
   * empty.
   */
  previousUntil: string | null
  /** The year a page shows when none is asked for. */
  defaultYear: number
}

const pad = (value: number, length: number) =>
  String(value).padStart(length, '0')

export const yearStart = (year: number) => `${pad(year, 4)}-01-01`
export const yearEnd = (year: number) => `${pad(year, 4)}-12-31`

/** `day` one year earlier, 29 February becoming 28 February. */
export function sameDayYearBefore(day: string): string {
  const year = Number(day.slice(0, 4)) - 1
  const month = day.slice(5, 7)
  const wanted = `${pad(year, 4)}-${month}-${day.slice(8, 10)}`
  const last = monthEnd(`${pad(year, 4)}-${month}`)
  return wanted < last ? wanted : last
}

/** The current year when it has data, else the year the data stops in. */
export function defaultYear(today: string, dataUntil: string | null): number {
  const current = Number(today.slice(0, 4))
  if (dataUntil === null) return current
  return Math.min(current, Number(dataUntil.slice(0, 4)))
}

/** Status of `year` and its comparison bounds, for data up to `dataUntil`. */
export function yearPeriod(
  year: number,
  dataUntil: string | null,
  today: string,
): YearPeriod {
  const base = {
    year,
    dataUntil,
    previousYear: year - 1,
    defaultYear: defaultYear(today, dataUntil),
  }
  if (dataUntil === null || dataUntil < yearStart(year)) {
    return { ...base, status: 'empty', until: null, previousUntil: null }
  }
  if (dataUntil >= yearEnd(year)) {
    return {
      ...base,
      status: 'complete',
      until: yearEnd(year),
      previousUntil: yearEnd(year - 1),
    }
  }
  return {
    ...base,
    status: 'partial',
    until: dataUntil,
    previousUntil: sameDayYearBefore(dataUntil),
  }
}
