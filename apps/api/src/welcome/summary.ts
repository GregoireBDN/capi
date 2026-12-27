import { OFFERED_MODULES, type ModuleId } from '@capi/shared/modules'
import { monthOf } from '#/common/calendar'
import { monthPeriod, type PeriodStatus } from '#/coverage'

/**
 * The rules of the welcome's « Ton mois » (#1535). Pure functions only: no
 * I/O, no logging (amounts are private).
 */

/** Categories named on the welcome; the others are merged. */
export const WELCOME_TOP_CATEGORIES = 3

/** The month the welcome shows and how far it is known. */
export interface ShownMonth {
  month: string
  status: Exclude<PeriodStatus, 'empty'>
  throughDay: number | null
}

/**
 * The last complete month that has operations, else the month the data
 * stops in when it has some (partial), else none. `months` are the months
 * with operations (`YYYY-MM`); a month before the first one is complete for
 * `coverage/` but has nothing to tell.
 */
export function shownMonth(
  months: readonly string[],
  dataUntil: string | null,
  today: string,
): ShownMonth | null {
  if (dataUntil === null) return null
  const last = monthOf(dataUntil)
  const known = months.filter((month) => month <= last).sort()
  const complete = [...known]
    .reverse()
    .find((month) => monthPeriod(month, dataUntil, today).status === 'complete')
  if (complete !== undefined) {
    return { month: complete, status: 'complete', throughDay: null }
  }
  if (known.at(-1) !== last) return null
  const { throughDay } = monthPeriod(last, dataUntil, today)
  return { month: last, status: 'partial', throughDay }
}

/** The biggest spending first, three at most, and what the others add up to. */
export function biggestCategories<T extends { spentCents: number }>(
  categories: readonly T[],
  totalCents: number,
): { top: T[]; restCents: number } {
  const top = categories
    .filter((category) => category.spentCents > 0)
    .sort((a, b) => b.spentCents - a.spentCents)
    .slice(0, WELCOME_TOP_CATEGORIES)
  const named = top.reduce((total, category) => total + category.spentCents, 0)
  return { top, restCents: totalCents - named }
}

/**
 * The offered needs Capi found something for, in the welcome's order:
 * Abonnements with a recurring debit, Enveloppes with money moved to
 * savings. Shared expenses, investments and the others are never guessed.
 */
export function suggestedModules(found: {
  recurringCount: number
  savedCents: number
}): ModuleId[] {
  const wanted = new Set<ModuleId>()
  if (found.recurringCount > 0) wanted.add('subscriptions')
  if (found.savedCents > 0) wanted.add('envelopes')
  return OFFERED_MODULES.filter((id) => wanted.has(id))
}
