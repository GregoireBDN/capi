import { expectedOccurrences } from '#/forecast/project'
import { recurringShareOf } from '#/owed/shares'
import type { RecurringItemDto } from '#/recurring/dto/recurring.dto'
import { monthEnd, monthStart } from '#/common/calendar'
import { roundToEuro } from './budget-math'

/**
 * The subscriptions and fixed charges inside each budget line (#999, the
 * owner's « A · Dans chaque ligne »): which confirmed debits of a category
 * were charged in a month and which are still to come. Pure: no I/O, no
 * logging (names and amounts are private).
 */

/** The fields of a recurring item read here. */
export type FixedChargeSeries = Pick<
  RecurringItemDto,
  | 'id'
  | 'accountId'
  | 'name'
  | 'direction'
  | 'status'
  | 'active'
  | 'cadence'
  | 'amountType'
  | 'isFixedCost'
  | 'typicalAmountCents'
  | 'ownMonthlyEquivalentCents'
  | 'nextExpectedDate'
  | 'endedOn'
  | 'termMonths'
  | 'creditCents'
  | 'categoryId'
  | 'categoryName'
  | 'categoryColor'
> & {
  occurrences: readonly { date: string; amountCents: number }[]
  /** Shared with a contact (#359): their part of each charge from `from`. */
  share: {
    bps: number | null
    amountCents: number | null
    from: string
  } | null
}

/** One charge of a recurring item in the month. */
interface FixedCharge {
  recurringItemId: string
  name: string
  /** The owner's part, positive cents (a contact's share left out). */
  amountCents: number
  /** Booked in the month (bank row or « Prévu »), else still to come. */
  charged: boolean
  /** Day it was booked, or the day it is expected. */
  on: string
}

/** A category's charges of the month. */
export interface CategoryFixedCharges {
  categoryId: string
  charges: FixedCharge[]
  /** Every charge of the month, booked or to come. */
  fixedCents: number
  /** The charges still to come. */
  toComeCents: number
  /**
   * Monthly equivalent of the category's items that past averages count
   * (prepaid ones are left out of averages like one-offs).
   */
  averagedCents: number
}

/**
 * The charges of `month` per expense category, for the confirmed debits of
 * a category: each occurrence booked in the month, then each still expected
 * by the forecast's rules (`expectedOccurrences`: nothing already booked,
 * missed, on or after its end date, nor covered by a credit), each at the
 * owner's part. `horizons` is
 * the day each account's data goes up to. Charges are sorted by day, the
 * categories by their fixed amount, biggest first.
 */
export function fixedChargesByCategory(
  items: readonly FixedChargeSeries[],
  month: string,
  horizons: ReadonlyMap<string, string>,
): CategoryFixedCharges[] {
  const start = monthStart(month)
  const end = monthEnd(month)
  const byCategory = new Map<string, CategoryFixedCharges>()
  for (const item of items) {
    if (item.status !== 'confirmed' || item.direction !== 'debit') continue
    if (item.categoryId === null) continue
    const charges = [
      ...booked(item, start, end),
      ...(item.active ? toCome(item, { start, end }, horizons) : []),
    ]
    if (charges.length === 0) continue
    const line = byCategory.get(item.categoryId) ?? {
      categoryId: item.categoryId,
      charges: [],
      fixedCents: 0,
      toComeCents: 0,
      averagedCents: 0,
    }
    for (const charge of charges) {
      line.charges.push(charge)
      line.fixedCents += charge.amountCents
      if (!charge.charged) line.toComeCents += charge.amountCents
    }
    if (item.termMonths === null) {
      line.averagedCents += item.ownMonthlyEquivalentCents
    }
    byCategory.set(item.categoryId, line)
  }
  const lines = [...byCategory.values()]
  for (const line of lines) {
    line.charges.sort(
      (a, b) => a.on.localeCompare(b.on) || b.amountCents - a.amountCents,
    )
  }
  return lines.sort((a, b) => b.fixedCents - a.fixedCents)
}

/**
 * The owner's part of a charge on `on`: what budgets count, like
 * `transaction_lines` (a contact's share of a shared subscription left out).
 */
function ownPart(item: FixedChargeSeries, cents: number, on: string): number {
  if (item.share === null || on < item.share.from) return cents
  return cents - recurringShareOf(cents, item.share)
}

function booked(
  item: FixedChargeSeries,
  start: string,
  end: string,
): FixedCharge[] {
  return item.occurrences
    .filter((o) => o.date >= start && o.date <= end)
    .map((o) => ({
      recurringItemId: item.id,
      name: item.name,
      amountCents: ownPart(item, Math.abs(o.amountCents), o.date),
      charged: true,
      on: o.date,
    }))
}

function toCome(
  item: FixedChargeSeries,
  { start, end }: { start: string; end: string },
  horizons: ReadonlyMap<string, string>,
): FixedCharge[] {
  const expected = expectedOccurrences(
    {
      id: item.id,
      accountId: item.accountId,
      name: item.name,
      direction: item.direction,
      cadence: item.cadence,
      amountType: item.amountType,
      isFixedCost: item.isFixedCost,
      typicalAmountCents: item.typicalAmountCents,
      nextExpectedDate: item.nextExpectedDate,
      endedOn: item.endedOn,
      termMonths: item.termMonths,
      creditCents: item.creditCents,
      bookedDates: item.occurrences.map((o) => o.date),
      categoryName: item.categoryName,
      categoryColor: item.categoryColor,
    },
    { today: start, start, monthEnd: end },
    horizons.get(item.accountId) ?? null,
  )
  return expected
    .filter((o) => o.expectedDate >= start)
    .map((o) => ({
      recurringItemId: item.id,
      name: item.name,
      amountCents: ownPart(item, Math.abs(o.amountCents), o.expectedDate),
      charged: false,
      on: o.expectedDate,
    }))
}

/**
 * « Préparer le budget »: the month's fixed charges plus the average of the
 * rest (the past average less the monthly part of the items it counts,
 * never below zero), rounded to the euro; the average alone without fixed
 * charges.
 */
export function preparedTargetCents(
  averageCents: number,
  fixed: Pick<CategoryFixedCharges, 'fixedCents' | 'averagedCents'> | null,
): { restCents: number; suggestedCents: number } {
  if (fixed === null) {
    return {
      restCents: averageCents,
      suggestedCents: roundToEuro(averageCents),
    }
  }
  const restCents = Math.max(0, averageCents - fixed.averagedCents)
  return {
    restCents,
    suggestedCents: roundToEuro(fixed.fixedCents + restCents),
  }
}
