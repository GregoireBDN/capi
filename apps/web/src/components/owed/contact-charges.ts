import {
  contactChargesControllerCreate,
  contactChargesControllerStop,
} from '#/api'
import type { CreateContactChargeDto, TransactionDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { createDebt } from './queries'
import { unwrap } from '#/lib/queries'

/**
 * Charges a contact pays every month (#1027): « Quelqu’un a payé pour moi »
 * « Chaque mois », its debt written by Capi on that day each month.
 */
const createContactCharge = (body: CreateContactChargeDto) =>
  unwrap(contactChargesControllerCreate({ body, throwOnError: false }))
export const stopContactCharge = (id: string) =>
  unwrap(contactChargesControllerStop({ path: { id }, throwOnError: false }))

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
 * Saves « Quelqu’un a payé pour moi »: once (the debt's transaction), or
 * « Chaque mois » (null: Capi writes the debts).
 */
export function saveDebt(
  body: CreateContactChargeDto,
  monthly: boolean,
): Promise<TransactionDto | null> {
  return monthly ? createContactCharge(body).then(() => null) : createDebt(body)
}

/** « 15,00 € », « 15,00 € / mois » when it comes back every month. */
export function owedText(cents: number, monthly: boolean): string {
  return monthly ? `${formatCents(cents)} / mois` : formatCents(cents)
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
