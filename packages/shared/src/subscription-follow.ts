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

const CADENCE_LABELS: Record<FollowCadence, string> = {
  monthly: 'Chaque mois',
  weekly: 'Chaque semaine',
}

/** The value of the editor's « Abonnement » row (#784). */
export function followLabel(choice: FollowChoice): string {
  if (choice.termMonths) return `${choice.termMonths} mois`
  return choice.cadence ? CADENCE_LABELS[choice.cadence] : 'Non'
}

/** Terms offered for a prepaid subscription (#314). */
export const PREPAID_TERMS = [12, 24, 36] as const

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
