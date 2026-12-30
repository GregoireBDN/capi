import { centsToInput, parseEurosToCents } from './amounts'
import { CADENCE_PER_YEAR, sectionOf } from './recurring'
import type {
  RecurringCadence,
  RecurringItem,
  RecurringSection,
} from './recurring'
import { prepaidMonthlyCents } from './subscription-follow'
import type { PayPeriod } from './subscription-follow'

/** The editor of a recurring item (#1253): its draft, what it sends. */

/** What `PATCH /api/recurring/:id` takes from the editor. */
export interface RecurringItemUpdate {
  name?: string
  icon?: string | null
  categoryId?: string | null
  isFixedCost?: boolean
  isSubscription?: boolean
  amountCents?: number | null
  cadence?: RecurringCadence | null
  notes?: string | null
  termMonths?: number | null
  createsExpected?: boolean
}

/** What the editor of a recurring item changes, before it is saved. */
export interface RecurringDraft {
  name: string
  categoryId: string
  section: RecurringSection
  /** The owner's amount as typed; empty follows the detection (#767). */
  amount: string
  createsExpected: boolean
  cadence: RecurringCadence
  notes: string
  /** Paid upfront for this many months; null is charged each period. */
  termMonths: number | null
  /** The owner's mark (#1217); null is automatic. */
  icon: string | null
}

export function draftOf(item: RecurringItem): RecurringDraft {
  return {
    name: item.name,
    categoryId: item.categoryId ?? '',
    section: sectionOf(item),
    amount:
      item.amountOverrideCents === null
        ? ''
        : centsToInput(item.amountOverrideCents),
    createsExpected: item.createsExpected,
    cadence: item.cadence,
    notes: item.notes ?? '',
    termMonths: item.termMonths,
    icon: item.icon,
  }
}

/** The amount typed in cents; null when empty or not an amount. */
function typedCents(draft: RecurringDraft): number | null {
  return draft.amount.trim() === '' ? null : parseEurosToCents(draft.amount)
}

export function draftErrors(draft: RecurringDraft) {
  const cents = typedCents(draft)
  const amountWrong =
    draft.termMonths === null &&
    draft.amount.trim() !== '' &&
    (cents === null || cents <= 0)
  return {
    name: draft.name.trim() === '' ? 'Indiquez un nom.' : null,
    amount: amountWrong ? 'Indiquez un montant.' : null,
  }
}

/** The `PATCH` body: what the draft says, and only what may be sent. */
export function draftBody(
  item: RecurringItem,
  draft: RecurringDraft,
): RecurringItemUpdate {
  const { termMonths, section, createsExpected, cadence, icon } = draft
  const amountCents = typedCents(draft)
  return {
    name: draft.name.trim(),
    categoryId: draft.categoryId || null,
    ...(item.direction === 'debit' && {
      isFixedCost: section !== 'variable',
      isSubscription: section === 'subscription',
    }),
    // A prepaid item is priced by its payment (#767).
    ...(termMonths === null &&
      amountCents !== item.amountOverrideCents && { amountCents }),
    ...(createsExpected !== item.createsExpected && { createsExpected }),
    // A prepaid item renews by its term: its cadence is left alone.
    ...(termMonths === null && { cadence }),
    ...(termMonths !== item.termMonths && { termMonths }),
    ...(icon !== item.icon && { icon }),
    notes: draft.notes.trim() || null,
  }
}

/** What a prepaid term is priced from: its payment, or the latest charge. */
export function paymentCents(item: RecurringItem): number {
  return item.termMonths ? item.typicalAmountCents : item.latestAmountCents
}

/**
 * The item as the draft would make it: the editor's card follows the amount
 * and the rhythm being chosen, before they are saved (#767).
 */
export function previewItem<T extends RecurringItem>(
  item: T,
  draft: RecurringDraft,
): T {
  const { termMonths, cadence } = draft
  if (termMonths !== null) {
    if (termMonths === item.termMonths) return item
    const paid = paymentCents(item)
    return {
      ...item,
      termMonths,
      typicalAmountCents: paid,
      monthlyEquivalentCents: prepaidMonthlyCents(paid, termMonths),
      yearlyCostCents: Math.round((paid * 12) / termMonths),
    }
  }
  const typed = draftErrors(draft).amount === null ? typedCents(draft) : null
  if (
    item.termMonths === null &&
    cadence === item.cadence &&
    typed === item.amountOverrideCents
  ) {
    return item
  }
  const amountCents = typed ?? item.detectedAmountCents
  const varies = item.minAmountCents !== item.maxAmountCents
  return {
    ...item,
    termMonths: null,
    cadence,
    typicalAmountCents: amountCents,
    amountType: typed === null && varies ? item.amountType : 'fixed',
    yearlyCostCents: amountCents * CADENCE_PER_YEAR[cadence],
  }
}

/** The item opened, as the list has it now (its share just changed). */
export function currentItem<T extends { id: string }>(
  items: readonly T[] | undefined,
  opened: T | null,
): T | null {
  return items?.find((item) => item.id === opened?.id) ?? opened
}

/** The terms a cadence longer than a month stands for (#439). */
const CADENCE_MONTHS = { quarterly: 3, yearly: 12 } as const

/** A cadence as the one answer of « Rythme »: a quarter is 3 months. */
export function periodOfCadence(cadence: RecurringCadence): PayPeriod {
  return cadence === 'weekly' || cadence === 'monthly'
    ? cadence
    : CADENCE_MONTHS[cadence]
}

/** How often the draft says it is paid. */
export function draftPeriod(draft: RecurringDraft): PayPeriod {
  return draft.termMonths ?? periodOfCadence(draft.cadence)
}

/**
 * The draft once `period` is picked. A quarter or a year is a cadence, as
 * it always was: the API makes a confirmed debit of it a prepaid item of 3
 * or 12 months (#439). A debit already paid for a term changes its term,
 * and a longer period is always a term, priced by its payment.
 */
export function periodPatch(
  item: Pick<RecurringItem, 'direction' | 'termMonths'>,
  period: PayPeriod,
): Partial<RecurringDraft> {
  if (typeof period !== 'number') return { cadence: period, termMonths: null }
  const cadence = period === 3 ? 'quarterly' : period === 12 ? 'yearly' : null
  const term = item.direction === 'debit' && item.termMonths !== null
  return cadence && !term
    ? { cadence, termMonths: null }
    : { termMonths: period }
}

/** The periods « Rythme » offers an income. */
export const CREDIT_PERIODS: readonly PayPeriod[] = ['weekly', 'monthly', 3, 12]
