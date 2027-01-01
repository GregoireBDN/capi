import type { RecurringItem } from './recurring'

/** A synthetic recurring item (fake merchant and amounts), for the tests. */
export function recurringItem(
  overrides: Partial<RecurringItem> = {},
): RecurringItem {
  const item: RecurringItem = {
    id: 'item-1',
    name: 'Exemple',
    icon: null,
    direction: 'debit',
    status: 'confirmed',
    categoryId: null,
    isFixedCost: true,
    isSubscription: false,
    cadence: 'monthly',
    amountType: 'fixed',
    typicalAmountCents: 1_000,
    amountOverrideCents: null,
    detectedAmountCents: 1_000,
    latestAmountCents: 1_000,
    minAmountCents: 1_000,
    maxAmountCents: 1_000,
    yearlyCostCents: 12_000,
    monthlyEquivalentCents: 1_000,
    priceChangeCents: null,
    priceChangedOn: null,
    confidence: 0.9,
    active: true,
    firstSeenDate: '2026-01-10',
    lastSeenDate: '2026-10-10',
    nextExpectedDate: '2026-11-10',
    occurrenceCount: 10,
    notes: null,
    endedOn: null,
    ended: false,
    chargedAfterEnd: null,
    termMonths: null,
    renewalDate: null,
    renewalReminder: false,
    createsExpected: true,
    share: null,
    categoryParts: [],
    justForMe: false,
    ownMonthlyEquivalentCents: 0,
    ownYearlyCostCents: 0,
    ...overrides,
  }
  // Not shared (#359): the owner's part is the whole cost.
  return {
    ...item,
    ownMonthlyEquivalentCents:
      overrides.ownMonthlyEquivalentCents ?? item.monthlyEquivalentCents,
    ownYearlyCostCents: overrides.ownYearlyCostCents ?? item.yearlyCostCents,
    // Detected as typed unless the owner set an amount (#767).
    detectedAmountCents:
      overrides.detectedAmountCents ?? item.typicalAmountCents,
  }
}
