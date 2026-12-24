import { useState } from 'react'
import type {
  RecurringCadence,
  RecurringItemDto,
  UpdateRecurringItemDto,
} from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { prepaidMonthlyCents } from '@capi/shared/subscription-follow'
import { CADENCE_PER_YEAR } from './format'
import { sectionOf } from './SectionChoice'
import type { RecurringSection } from './SectionChoice'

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

export function draftOf(item: RecurringItemDto): RecurringDraft {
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
  item: RecurringItemDto,
  draft: RecurringDraft,
): UpdateRecurringItemDto {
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
export function paymentCents(item: RecurringItemDto): number {
  return item.termMonths ? item.typicalAmountCents : item.latestAmountCents
}

/**
 * The item as the draft would make it: the editor's card follows the amount
 * and the rhythm being chosen, before they are saved (#767).
 */
export function previewItem(
  item: RecurringItemDto,
  draft: RecurringDraft,
): RecurringItemDto {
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
export function currentItem(
  items: readonly RecurringItemDto[] | undefined,
  opened: RecurringItemDto | null,
): RecurringItemDto | null {
  return items?.find((item) => item.id === opened?.id) ?? opened
}

export function useRecurringDraft(item: RecurringItemDto) {
  const [draft, setDraft] = useState(() => draftOf(item))
  return {
    draft,
    errors: draftErrors(draft),
    change: (patch: Partial<RecurringDraft>) =>
      setDraft((current) => ({ ...current, ...patch })),
  }
}
