import type {
  RecurringItemDto,
  RecurringSummaryDto,
  RecurringTotalDto,
} from './dto/recurring.dto'

/**
 * The totals of « Abonnements » (`RecurringService.summary`). Pure
 * functions only: no I/O, no logging (amounts are private).
 */

function emptyTotal(): RecurringTotalDto {
  return { monthlyCents: 0, yearlyCents: 0, count: 0 }
}

function addTo(total: RecurringTotalDto, yearlyCents: number) {
  total.yearlyCents += yearlyCents
  total.monthlyCents = Math.round(total.yearlyCents / 12)
  total.count++
}

/**
 * Totals of the active items not cancelled as of today, and how many are
 * inactive or ended. Each counts the owner's part of an item shared with a
 * contact (#359, an income #950).
 */
export function summaryOf(
  items: readonly RecurringItemDto[],
): Omit<RecurringSummaryDto, 'suggestedCount'> {
  const debits = {
    ...emptyTotal(),
    fixed: emptyTotal(),
    variable: emptyTotal(),
    subscriptions: emptyTotal(),
  }
  const credits = emptyTotal()
  let inactiveCount = 0
  let endedCount = 0
  for (const item of items) {
    if (item.ended) {
      endedCount++
      continue
    }
    if (!item.active) {
      inactiveCount++
      continue
    }
    if (item.direction === 'credit') {
      addTo(credits, item.ownYearlyCostCents)
      continue
    }
    addTo(debits, item.ownYearlyCostCents)
    addTo(
      item.isFixedCost ? debits.fixed : debits.variable,
      item.ownYearlyCostCents,
    )
    if (item.isSubscription) {
      addTo(debits.subscriptions, item.ownYearlyCostCents)
    }
  }
  return { debits, credits, inactiveCount, endedCount }
}
