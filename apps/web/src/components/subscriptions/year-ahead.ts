import type { RecurringItemDto } from '#/api/types.gen'
import { shiftMonth } from '@capi/shared/calendar'
import { addMonths } from '@capi/shared/days'

/** The window of « L'année qui vient »: the months after the current one. */
export const YEAR_AHEAD_MONTHS = 12

/** One renewal of a prepaid item (a quarterly or yearly charge). */
export interface YearAheadCharge {
  item: RecurringItemDto
  date: string
  /** The owner's part, like the page's totals (#359). */
  amountCents: number
}

export interface YearAheadMonth {
  /** `YYYY-MM`. */
  month: string
  totalCents: number
  charges: YearAheadCharge[]
}

export interface YearAhead {
  months: YearAheadMonth[]
  totalCents: number
  /** Still to come this month, before the window: never in the total. */
  restOfMonthCents: number
}

/** What one charge costs the owner: its price less a contact's share. */
function ownChargeCents(item: RecurringItemDto): number {
  if (!item.share || item.yearlyCostCents === 0) return item.typicalAmountCents
  return Math.round(
    (item.typicalAmountCents * item.ownYearlyCostCents) / item.yearlyCostCents,
  )
}

/**
 * Every renewal of `item` from `today` to the end of `lastMonth`: its next
 * one (`renewalDate`, computed by the API), then one per term. Each is
 * counted from the first, so a 31st never drifts to the 28th. None on or
 * after its cancellation.
 */
function renewals(
  item: RecurringItemDto,
  today: string,
  lastMonth: string,
): string[] {
  const { termMonths, renewalDate, endedOn } = item
  if (!termMonths || !renewalDate) return []
  if (item.status !== 'confirmed' || item.direction !== 'debit') return []
  if (!item.active || item.ended) return []
  const dates: string[] = []
  for (let term = 0; ; term += 1) {
    const date = addMonths(renewalDate, term * termMonths)
    if (date.slice(0, 7) > lastMonth) return dates
    if (endedOn !== null && date >= endedOn) return dates
    if (date >= today) dates.push(date)
  }
}

/**
 * « L'année qui vient » (#1250): the 12 months after the current one, each
 * with the quarterly, yearly and prepaid charges it will bring, oldest
 * first. Read from the recurring items as they are: no rule of its own on
 * what counts.
 */
export function yearAhead(
  items: readonly RecurringItemDto[],
  today: string,
): YearAhead {
  const current = today.slice(0, 7)
  const last = shiftMonth(current, YEAR_AHEAD_MONTHS)
  const charges = items
    .flatMap((item) =>
      renewals(item, today, last).map((date) => ({
        item,
        date,
        amountCents: ownChargeCents(item),
      })),
    )
    .filter((charge) => charge.amountCents > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const sum = (list: readonly YearAheadCharge[]) =>
    list.reduce((total, charge) => total + charge.amountCents, 0)
  const inMonth = (month: string) =>
    charges.filter((charge) => charge.date.startsWith(month))
  const months = Array.from({ length: YEAR_AHEAD_MONTHS }, (_, index) => {
    const month = shiftMonth(current, index + 1)
    const due = inMonth(month)
    return { month, charges: due, totalCents: sum(due) }
  })
  return {
    months,
    totalCents: months.reduce((total, month) => total + month.totalCents, 0),
    restOfMonthCents: sum(inMonth(current)),
  }
}
