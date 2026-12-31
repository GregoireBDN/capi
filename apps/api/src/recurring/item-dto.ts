import type { SelectRecurringItem } from '#/database/schema'
import { daysBetween } from '#/common/calendar'
import {
  CADENCE_SPECS,
  describeSeries,
  monthlyEquivalentCents,
  type SeriesStats,
  STALE_PERIODS,
  type TransactionGroup,
  yearlyCostCents,
} from './detect.rules'
import {
  RECURRING_AMOUNT_RUNS_SHOWN,
  RECURRING_OCCURRENCES_SHOWN,
  type RecurringAmountRunDto,
  type RecurringItemDto,
} from './dto/recurring.dto'
import { readRecurringIcon } from './item-icon'
import { planPending } from './plan'
import {
  prepaidActive,
  prepaidMonthlyCents,
  prepaidYearlyCents,
  renewalDate,
  renewalReminderDue,
} from './prepaid'

/**
 * A recurring item as the API shows it, from its stored row and its
 * series' transactions (or its prepaid payments). Pure functions only: no
 * I/O, no logging (amounts are private).
 */

/** An item's row with what its joins add. */
export interface ItemRow {
  item: SelectRecurringItem
  accountName: string
  shareContactName: string | null
  categorySlug: string | null
  categoryName: string | null
  categoryColor: string | null
  categoryIcon: RecurringItemDto['categoryIcon']
  cancellationProofId: string | null
}

/** An item before its share (#359) is added (`withShare`). */
export type BaseItemDto = Omit<
  RecurringItemDto,
  'share' | 'categoryParts' | 'ownMonthlyEquivalentCents' | 'ownYearlyCostCents'
>

/** A payment linked to a prepaid item (#314). */
export interface PrepaidPayment {
  transactionId: string
  date: string
  /** Positive cents. */
  amountCents: number
}

/** What an item's DTO is made from. */
export interface ItemDtoInput {
  row: ItemRow
  /** Its prepaid payments, oldest first (none for an item charged per period). */
  payments: readonly PrepaidPayment[]
  /** Its series' transactions, when any are still there. */
  group: Pick<TransactionGroup, 'occurrences'> | undefined
  /** The day its account's statements go up to. */
  asOf: string
  today: string
}

function mostFrequent(values: readonly (string | null)[]): string | null {
  const counts = new Map<string, number>()
  let best: string | null = null
  for (let i = values.length - 1; i >= 0; i--) {
    const value = values[i]
    if (value === null) continue
    const count = (counts.get(value) ?? 0) + 1
    counts.set(value, count)
    if (best === null || count > counts.get(best)!) best = value
  }
  return best
}

/** What every item shows the same way, prepaid or not. */
function itemFields(row: ItemRow, today: string) {
  const { item } = row
  const { endedOn } = item
  return {
    id: item.id,
    accountId: item.accountId,
    accountName: row.accountName,
    merchantKey: item.merchantKey,
    name: item.name,
    icon: readRecurringIcon(item.icon),
    direction: item.direction,
    status: item.status,
    categoryId: item.categoryId,
    categorySlug: row.categorySlug,
    categoryName: row.categoryName,
    categoryColor: row.categoryColor,
    categoryIcon: row.categoryIcon,
    isFixedCost: item.isFixedCost,
    isSubscription: item.isSubscription,
    cadence: item.cadenceOverride ?? item.cadence,
    detectedCadence: item.cadence,
    cadenceOverridden: item.cadenceOverride !== null,
    notes: item.notes,
    endedOn,
    ended: endedOn !== null && endedOn <= today,
    cancellationProofId: row.cancellationProofId,
    createsExpected: item.createsExpected,
    justForMe: item.justForMe,
  }
}

/** The latest charges shown, newest first, and the price history. */
function occurrenceFields(
  occurrences: readonly {
    transactionId: string
    date: string
    amountCents: number
  }[],
) {
  return {
    occurrenceCount: occurrences.length,
    occurrences: occurrences
      .slice(-RECURRING_OCCURRENCES_SHOWN)
      .reverse()
      .map(({ transactionId, date, amountCents }) => ({
        transactionId,
        date,
        amountCents,
      })),
    amountRuns: amountRuns(occurrences),
  }
}

/** A series' amounts: the owner's when set (#767), else the detected ones. */
function seriesAmounts(item: SelectRecurringItem, stats: SeriesStats | null) {
  const detectedAmountCents =
    stats?.typicalAmountCents ?? item.typicalAmountCents
  const typicalAmountCents = item.amountCents ?? detectedAmountCents
  return {
    amountType:
      item.amountCents !== null
        ? ('fixed' as const)
        : (stats?.amountType ?? item.amountType),
    typicalAmountCents,
    amountOverrideCents: item.amountCents,
    detectedAmountCents,
    latestAmountCents: stats?.latestAmountCents ?? typicalAmountCents,
    minAmountCents: stats?.minAmountCents ?? typicalAmountCents,
    maxAmountCents: stats?.maxAmountCents ?? typicalAmountCents,
    previousAmountCents: stats?.previousAmountCents ?? null,
    priceChangeCents: stats?.priceChangeCents ?? null,
    priceChangedOn: stats?.priceChangedOn ?? null,
  }
}

/** When a series was seen, when it comes next and whether it still runs. */
function seriesDates(
  item: SelectRecurringItem,
  stats: SeriesStats | null,
  asOf: string,
) {
  const cadence = item.cadenceOverride ?? item.cadence
  const lastSeenDate = stats?.lastDate ?? item.lastSeenDate
  // A plan whose first charge is still to come (#914): added by hand, or
  // changed from a day. Its next charge is that day.
  const pending = planPending(item.startsOn, cadence, lastSeenDate)
  return {
    active:
      pending ||
      (stats?.active ??
        daysBetween(lastSeenDate, asOf) <=
          STALE_PERIODS * CADENCE_SPECS[cadence].days),
    firstSeenDate: stats?.firstDate ?? lastSeenDate,
    lastSeenDate,
    nextExpectedDate: pending
      ? item.startsOn
      : (stats?.nextExpectedDate ?? item.nextExpectedDate),
    chargedAfterEnd:
      item.endedOn === null
        ? null
        : chargedAfterEnd(item.endedOn, stats, lastSeenDate),
  }
}

/** An item's DTO before its share: a prepaid one's, or a series'. */
export function itemDto(input: ItemDtoInput): BaseItemDto {
  const { row, group, asOf, today } = input
  const { item } = row
  if (item.termMonths !== null) return prepaidItemDto(input)
  const cadence = item.cadenceOverride ?? item.cadence
  const stats: SeriesStats | null = group?.occurrences.length
    ? describeSeries(group.occurrences, cadence, asOf)
    : null
  const amounts = seriesAmounts(item, stats)
  return {
    ...itemFields(row, today),
    searchText:
      mostFrequent(stats?.occurrences.map((o) => o.merchant) ?? []) ??
      item.merchantKey,
    ...amounts,
    yearlyCostCents: yearlyCostCents(amounts.typicalAmountCents, cadence),
    monthlyEquivalentCents: monthlyEquivalentCents(
      amounts.typicalAmountCents,
      cadence,
    ),
    confidence: stats?.confidence ?? item.confidence,
    ...seriesDates(item, stats, asOf),
    ...occurrenceFields(stats?.occurrences ?? []),
    startsOn: item.startsOn,
    creditCents: item.creditCents,
    awaitingBankRow: item.awaitingBankRow,
    termMonths: null,
    renewalDate: null,
    renewalReminder: false,
  }
}

/**
 * A prepaid item (#314) from its payments: the latest one is the price,
 * spread over the term for the monthly and yearly costs, and the renewal
 * is its date + the term. Without payments (all deleted), the stored
 * snapshot stands for them.
 */
function prepaidItemDto({
  row,
  payments,
  asOf,
  today,
}: ItemDtoInput): BaseItemDto {
  const { item } = row
  const termMonths = item.termMonths!
  const latest = payments.at(-1)
  const amountCents = latest?.amountCents ?? item.typicalAmountCents
  const lastSeenDate = latest?.date ?? item.lastSeenDate
  const renewalOn = renewalDate(lastSeenDate, termMonths)
  const amounts = payments.map((p) => p.amountCents)
  const previous = payments.at(-2)
  const priceChangeCents =
    previous && previous.amountCents !== amountCents
      ? amountCents - previous.amountCents
      : null
  const { endedOn } = item
  return {
    ...itemFields(row, today),
    searchText: item.merchantKey,
    amountType: 'fixed',
    typicalAmountCents: amountCents,
    amountOverrideCents: null,
    detectedAmountCents: amountCents,
    latestAmountCents: amountCents,
    minAmountCents: amounts.length ? Math.min(...amounts) : amountCents,
    maxAmountCents: amounts.length ? Math.max(...amounts) : amountCents,
    yearlyCostCents: prepaidYearlyCents(amountCents, termMonths),
    monthlyEquivalentCents: prepaidMonthlyCents(amountCents, termMonths),
    previousAmountCents:
      priceChangeCents === null ? null : previous!.amountCents,
    priceChangeCents,
    priceChangedOn: priceChangeCents === null ? null : lastSeenDate,
    confidence: 1,
    active: prepaidActive(renewalOn, asOf),
    firstSeenDate: payments[0]?.date ?? lastSeenDate,
    lastSeenDate,
    nextExpectedDate: renewalOn,
    ...occurrenceFields(payments),
    chargedAfterEnd:
      endedOn === null
        ? null
        : chargedAfterEnd(endedOn, { occurrences: payments }, lastSeenDate),
    startsOn: null,
    creditCents: null,
    awaitingBankRow: false,
    termMonths,
    renewalDate: renewalOn,
    renewalReminder:
      item.status === 'confirmed' &&
      renewalReminderDue({
        renewalOn,
        endedOn,
        renewalKeptOn: item.renewalKeptOn,
        today,
      }),
  }
}

/**
 * Latest occurrence booked on or after the cancellation date `endedOn` (a
 * cancellation the provider did not apply), else null. Without the series'
 * transactions, the stored last seen date stands for them.
 */
function chargedAfterEnd(
  endedOn: string,
  stats: { occurrences: readonly { date: string }[] } | null,
  lastSeenDate: string,
): string | null {
  const dates = stats
    ? stats.occurrences.map((occurrence) => occurrence.date)
    : [lastSeenDate]
  let latest: string | null = null
  for (const date of dates) {
    if (date >= endedOn && (latest === null || date > latest)) latest = date
  }
  return latest
}

/**
 * Consecutive occurrences of the same amount, newest first, at most
 * `RECURRING_AMOUNT_RUNS_SHOWN` (#279): the price history of a fixed series
 * in a few lines instead of one per charge. `occurrences` are oldest first.
 */
export function amountRuns(
  occurrences: readonly { date: string; amountCents: number }[],
): RecurringAmountRunDto[] {
  const runs: RecurringAmountRunDto[] = []
  for (const { date, amountCents } of occurrences) {
    const last = runs.at(-1)
    if (last && last.amountCents === amountCents) {
      last.to = date
      last.count++
    } else {
      runs.push({ amountCents, from: date, to: date, count: 1 })
    }
  }
  return runs.reverse().slice(0, RECURRING_AMOUNT_RUNS_SHOWN)
}
