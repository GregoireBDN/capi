/**
 * A charge that comes back every month (#1027): the day it repeats on.
 */

/** « le 5 », « le 1er », « le dernier jour » of each month. */
export function monthDayLabel(dayOfMonth: number): string {
  if (dayOfMonth >= 31) return 'le dernier jour'
  return dayOfMonth === 1 ? 'le 1er' : `le ${dayOfMonth}`
}

/** The day of the month a date repeats on (31: the month's last day). */
export function repeatDayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return day === last ? 31 : day
}

/**
 * The charge's day next month (#1036, « Le mois prochain »): the same day,
 * the last one when `date` is a month's last day or the day is missing.
 */
export function nextMonthDay(date: string): string {
  const [year, month] = date.split('-').map(Number)
  const index = year * 12 + month // next month, 0-based from year 0
  const nextYear = Math.floor(index / 12)
  const nextMonth = (index % 12) + 1
  const last = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate()
  const day = Math.min(repeatDayOf(date), last)
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
