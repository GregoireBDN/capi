import { centsToInput, parseEurosToCents } from './amounts'
import { addDays, addMonths } from './days'
import { CADENCE_PER_YEAR } from './recurring'
import type { RecurringItem } from './recurring'
import { DEFAULT_TERM, prepaidMonthlyCents } from './subscription-follow'
import type { PayPeriod } from './subscription-follow'
import { displayLabel } from './transaction-labels'

/**
 * « Nouvel abonnement » and « Changer d'offre » (#914, #1263), for the web
 * and the phone app: the draft, what is missing, the card's figures.
 */

/** What the rules read of the upfront payment of a prepaid one. */
export interface PlanPayment {
  rawLabel: string
  merchant: string | null
  prepaidSuggestion?: { termMonths: number } | null
}

/** What the rules read of the item whose plan changes. */
type PlanItem = Pick<
  RecurringItem,
  'name' | 'typicalAmountCents' | 'cadence' | 'nextExpectedDate'
> & { creditCents?: number | null }

export const NAME_MAX = 255
/** The term offered first: a year. */

/** How often a plan is charged (#914). */
export type PlanCadence = 'monthly' | 'weekly'

/** How a subscription is paid (#1263): each period, or upfront for a term. */
export type Rhythm = PlanCadence | 'prepaid'

/** What « Nouvel abonnement » holds before it is saved. */
export interface NewSubscription<TPayment extends PlanPayment = PlanPayment> {
  name: string
  amount: string
  rhythm: Rhythm
  startsOn: string
  /** Empty: the first bank account. */
  accountId: string
  /** null: « Abonnements »; empty: none. */
  categoryId: string | null
  credit: string
  contactId: string
  shareHow: 'half' | 'amount'
  shareAmount: string
  /** The upfront payment of a prepaid one (#314). */
  payment: TPayment | null
  termMonths: number
}

/** An empty draft, or the plan of `item` being changed (« Offre », #914). */
export function newSubscription<TPayment extends PlanPayment = PlanPayment>(
  item: PlanItem | null,
  today: string,
): NewSubscription<TPayment> {
  const next = item?.nextExpectedDate
  return {
    name: item?.name ?? '',
    amount: item ? centsToInput(item.typicalAmountCents) : '',
    rhythm: item?.cadence === 'weekly' ? 'weekly' : 'monthly',
    startsOn: next && next >= today ? next : today,
    accountId: '',
    categoryId: null,
    credit: item?.creditCents ? centsToInput(item.creditCents) : '',
    contactId: '',
    shareHow: 'amount',
    shareAmount: '',
    payment: null,
    termMonths: DEFAULT_TERM,
  }
}

/** How often the draft is paid: its rhythm, or its term in months. */
export function planPeriod(draft: NewSubscription): PayPeriod {
  return draft.rhythm === 'prepaid' ? draft.termMonths : draft.rhythm
}

/** The payment chosen, with the name and the term it suggests. */
export function withPayment<TPayment extends PlanPayment>(
  draft: NewSubscription<TPayment>,
  payment: TPayment,
): Partial<NewSubscription<TPayment>> {
  const before = draft.payment && displayLabel(draft.payment)
  const typed = draft.name.trim() !== '' && draft.name !== before
  return {
    payment,
    name: typed ? draft.name : displayLabel(payment).slice(0, NAME_MAX),
    termMonths: payment.prepaidSuggestion?.termMonths ?? draft.termMonths,
  }
}

/** The contact's part of each charge, null when it is not shared. */
export function shareOf(
  draft: NewSubscription,
): { bps: number } | { amountCents: number } | null {
  if (!draft.contactId) return null
  return draft.shareHow === 'half'
    ? { bps: 5_000 }
    : { amountCents: parseEurosToCents(draft.shareAmount) ?? 0 }
}

/** What a charge costs the owner once the contact's part is taken off. */
export function ownPartCents(
  amountCents: number,
  share: { bps?: number; amountCents?: number },
): number {
  const part =
    share.bps != null
      ? Math.round((amountCents * share.bps) / 10_000)
      : Math.min(share.amountCents ?? 0, amountCents)
  return amountCents - part
}

/** Whether the contact's part is missing, or more than the price. */
export function shareWrong(draft: NewSubscription): boolean {
  const share = shareOf(draft)
  if (!share || !('amountCents' in share)) return false
  const part = share.amountCents
  return part <= 0 || part > (parseEurosToCents(draft.amount) ?? 0)
}

/** Whether something is missing before it can be saved. */
export function isIncomplete(draft: NewSubscription): boolean {
  if (draft.name.trim() === '') return true
  if (draft.rhythm === 'prepaid') return draft.payment === null
  return (
    (parseEurosToCents(draft.amount) ?? 0) <= 0 ||
    draft.startsOn === '' ||
    shareWrong(draft)
  )
}

/**
 * The first charge of a series on or after `today`. `from` is its first
 * charge, or with `after` one already made: the next is a period later.
 */
export function nextChargeOn({
  from,
  cadence,
  today,
  after = false,
}: {
  from: string
  cadence: PlanCadence
  today: string
  after?: boolean
}): string {
  // Always from the first day: the 31st stays the 31st after a February.
  const at = (n: number) =>
    cadence === 'weekly' ? addDays(from, 7 * n) : addMonths(from, n)
  let n = after ? 1 : 0
  while (at(n) < today) n++
  return at(n)
}

/** What a subscription's card says, from how it is paid. */
export interface PlanFigures {
  /** Per period; a prepaid one's per month. */
  figureCents: number
  unit: 'mois' | 'semaine'
  /** The day of the next charge, or of the renewal. */
  nextOn: string
  yearlyCents: number
}

export function planFigures({
  rhythm,
  amountCents,
  termMonths,
  from,
  today,
  after = false,
}: {
  rhythm: Rhythm
  amountCents: number
  termMonths: number
  /** The first charge, or the payment's day. */
  from: string
  today: string
  /** `from` was charged already (see `nextChargeOn`). */
  after?: boolean
}): PlanFigures {
  if (rhythm === 'prepaid') {
    return {
      figureCents: prepaidMonthlyCents(amountCents, termMonths),
      unit: 'mois',
      nextOn: addMonths(from, termMonths),
      yearlyCents: prepaidMonthlyCents(amountCents * 12, termMonths),
    }
  }
  return {
    figureCents: amountCents,
    unit: rhythm === 'weekly' ? 'semaine' : 'mois',
    nextOn: nextChargeOn({ from, cadence: rhythm, today, after }),
    yearlyCents: amountCents * CADENCE_PER_YEAR[rhythm],
  }
}

/** The price, rhythm and first charge, the same added or changed (#914). */
export function planBody(draft: NewSubscription) {
  const cadence: PlanCadence = draft.rhythm === 'weekly' ? 'weekly' : 'monthly'
  const creditCents = parseEurosToCents(draft.credit) ?? 0
  return {
    amountCents: parseEurosToCents(draft.amount) ?? 0,
    cadence,
    startsOn: draft.startsOn,
    creditCents: creditCents > 0 ? creditCents : null,
  }
}
