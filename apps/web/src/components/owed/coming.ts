import type { ContactOwedDto } from '#/api/types.gen'
import { currentDay, monthOf } from '@capi/shared/calendar'
import { toCome } from '@capi/shared/owed'

/** What comes later and the day of the last of it, or nothing. */
export type Coming = { cents: number; date: string } | null

/** The latest of `dates`. */
const last = (dates: string[]) => dates.sort().at(-1) as string

/**
 * What is still to come from them this month (#1175): the sum of their
 * charges not booked nor paid ahead, and the day of the last one.
 */
export function comingTotal(expected: ContactOwedDto['expected']): Coming {
  const charges = toCome(expected)
  if (charges.length === 0) return null
  return {
    cents: charges.reduce(
      (sum, item) => sum + item.expectedCents - item.receivedCents,
      0,
    ),
    date: last(charges.map((item) => item.date)),
  }
}

/** A month's day for a charge's day of the month (31: the last day). */
function dayIn(month: string, dayOfMonth: number): string {
  const [year, m] = month.split('-').map(Number)
  const days = new Date(Date.UTC(year, m, 0)).getUTCDate()
  return `${month}-${String(Math.min(dayOfMonth, days)).padStart(2, '0')}`
}

/**
 * What he will owe them later this month (#1179): the charges they pay
 * every month for him (#1027) whose day is still ahead, the debt being
 * written on that day; one not started yet counts from its first day.
 */
export function comingOutTotal(
  items: ContactOwedDto['sharedItems'],
  today: string = currentDay(),
): Coming {
  const due = items.flatMap((item) => {
    if (item.direction !== 'credit' || !item.contactChargeId) return []
    const day = dayIn(monthOf(today), item.dayOfMonth ?? 31)
    const started = !item.startsOn || item.startsOn <= day
    return day > today && started ? [{ cents: item.monthlyCents, day }] : []
  })
  if (due.length === 0) return null
  return {
    cents: due.reduce((sum, item) => sum + item.cents, 0),
    date: last(due.map((item) => item.day)),
  }
}
