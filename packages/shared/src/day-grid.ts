/**
 * The calendar where a day is chosen (#1655, the owner's « Chiffres
 * seuls »), one rule for the web and the app: which days and which months it
 * offers. Calendar days are `YYYY-MM-DD`, months `YYYY-MM`, compared as text.
 */

import { monthOf } from './calendar'

/** How far the calendar goes without a bound: a contract signed long ago. */
const YEARS_BACK = 50
const YEARS_AHEAD = 30

/** The first and the last day one can choose, when there is one. */
export interface DayBounds {
  min?: string
  max?: string
}

function yearsFrom(day: string, years: number): string {
  const year = Number(day.slice(0, 4)) + years
  return `${String(year).padStart(4, '0')}-${day.slice(5, 7)}`
}

/** The first and the last month the calendar turns to. */
export function monthRange(
  today: string,
  { min, max }: DayBounds,
): { first: string; last: string } {
  return {
    first: min ? monthOf(min) : yearsFrom(today, -YEARS_BACK),
    last: max ? monthOf(max) : yearsFrom(today, YEARS_AHEAD),
  }
}

/** `month` brought back among those the calendar turns to. */
export function monthWithin(
  month: string,
  { first, last }: { first: string; last: string },
): string {
  if (month < first) return first
  return month > last ? last : month
}

/** The month it opens on: the chosen day's, else today's. */
export function openingMonth(
  value: string,
  today: string,
  bounds: DayBounds,
): string {
  return monthWithin(monthOf(value || today), monthRange(today, bounds))
}

export function canPickDay(day: string, { min, max }: DayBounds): boolean {
  return (!min || day >= min) && (!max || day <= max)
}
