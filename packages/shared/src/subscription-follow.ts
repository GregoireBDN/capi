import type { FollowCadence } from './transaction-draft'

/**
 * Following an expense as a subscription (#784): what the editor's
 * « Abonnement » chooses, and what a term paid upfront comes to a month.
 */

/** What the « Abonnement » screen chooses: one of the two, or neither. */
export interface FollowChoice {
  cadence: FollowCadence | null
  termMonths: number | null
}

/** The value of the editor's « Abonnement » row (#784). */
export function followLabel(choice: FollowChoice): string {
  const period = periodOf(choice)
  return period === null ? 'Non' : periodLabel(period)
}

/** Terms offered beyond a year (#314). */
const PREPAID_TERMS = [12, 24, 36] as const

/**
 * `amountCents` ÷ `termMonths` rounded half to even, like the API: the
 * monthly equivalent of a prepaid subscription.
 */
export function prepaidMonthlyCents(
  amountCents: number,
  termMonths: number,
): number {
  const quotient = Math.floor(amountCents / termMonths)
  const twice = 2 * (amountCents - quotient * termMonths)
  return twice > termMonths || (twice === termMonths && quotient % 2 === 1)
    ? quotient + 1
    : quotient
}

/** The term a payment upfront starts on. */
export const DEFAULT_TERM = 12

/**
 * How often a subscription is paid, one question for every case (the
 * owner's « Une liste », 2026-12-30): each week, each month, or once for a
 * number of months. Paid for several months, it counts each month for its
 * part, which every choice shows.
 */
export type PayPeriod = FollowCadence | number

/** The periods offered, the shortest first. */
export const PAY_PERIODS: readonly PayPeriod[] = [
  'weekly',
  'monthly',
  3,
  ...PREPAID_TERMS,
]

/** « Chaque année », « Tous les 3 mois », « Tous les 2 ans ». */
export function periodLabel(period: PayPeriod): string {
  if (period === 'weekly') return 'Chaque semaine'
  if (period === 'monthly' || period === 1) return 'Chaque mois'
  if (period === 12) return 'Chaque année'
  return period % 12 === 0
    ? `Tous les ${period / 12} ans`
    : `Tous les ${period} mois`
}

/**
 * A period inside a sentence: « payé chaque année », « payés tous les 2
 * ans ». The words « prépayé » and « payé d'avance » are not used on
 * screen (the owner, 2026-12-30).
 */
export function everyWords(period: PayPeriod): string {
  const label = periodLabel(period)
  return label.charAt(0).toLowerCase() + label.slice(1)
}

/** What `amountCents` paid each `period` comes to a month. */
export function periodMonthlyCents(
  amountCents: number,
  period: PayPeriod,
): number {
  if (period === 'monthly') return amountCents
  // 52 weeks a year, as the API counts them (`CADENCE_SPECS`).
  if (period === 'weekly') return prepaidMonthlyCents(amountCents * 52, 12)
  return prepaidMonthlyCents(amountCents, period)
}

/** The periods to choose from: `offered`, and the one chosen if unusual. */
export function periodsWith(
  chosen: PayPeriod | null,
  offered: readonly PayPeriod[] = PAY_PERIODS,
): PayPeriod[] {
  if (chosen === null || offered.includes(chosen)) return [...offered]
  const months = (period: PayPeriod) =>
    period === 'weekly' ? 0 : period === 'monthly' ? 1 : period
  return [...offered, chosen].sort((a, b) => months(a) - months(b))
}

/** The period a choice says; null while the expense is not followed. */
export function periodOf(choice: FollowChoice): PayPeriod | null {
  return choice.termMonths ?? choice.cadence
}

/** The choice a period makes: a cadence, or a term in months. */
export function choiceOf(period: PayPeriod): FollowChoice {
  return typeof period === 'number'
    ? { cadence: null, termMonths: period }
    : { cadence: period, termMonths: null }
}

/** A period as a list's value, and back. */
export const periodKey = (period: PayPeriod): string => String(period)
export function periodOfKey(key: string): PayPeriod {
  return key === 'weekly' || key === 'monthly' ? key : Number(key)
}
