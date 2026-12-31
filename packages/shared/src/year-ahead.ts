import { formatMonth, shiftMonth } from './calendar'
import { addMonths } from './days'
import { RECURRING_SECTIONS, sectionOf } from './recurring'
import type { RecurringItem, RecurringSection } from './recurring'

/** The window of « L'année qui vient »: the months after the current one. */
export const YEAR_AHEAD_MONTHS = 12

/** One renewal of a prepaid item (a quarterly or yearly charge). */
export interface YearAheadCharge<T extends RecurringItem = RecurringItem> {
  item: T
  date: string
  /** The owner's part, like the page's totals (#359). */
  amountCents: number
}

export interface YearAheadMonth<T extends RecurringItem = RecurringItem> {
  /** `YYYY-MM`. */
  month: string
  totalCents: number
  charges: YearAheadCharge<T>[]
}

export interface YearAhead<T extends RecurringItem = RecurringItem> {
  months: YearAheadMonth<T>[]
  totalCents: number
  /** Still to come this month, before the window: never in the total. */
  restOfMonthCents: number
}

/**
 * The owner's part of `cents` of an item: less a contact's share, its own
 * (#359) or its category's (#1879), which the API counts in its own cost.
 */
export function ownPart(
  item: Pick<RecurringItem, 'yearlyCostCents' | 'ownYearlyCostCents'>,
  cents: number,
): number {
  const { yearlyCostCents, ownYearlyCostCents } = item
  if (yearlyCostCents === 0 || ownYearlyCostCents === yearlyCostCents) {
    return cents
  }
  return Math.round((cents * ownYearlyCostCents) / yearlyCostCents)
}

/**
 * Every renewal of `item` from `today` to the end of `lastMonth`: its next
 * one (`renewalDate`, computed by the API), then one per term. Each is
 * counted from the first, so a 31st never drifts to the 28th. None on or
 * after its cancellation.
 */
function renewals(
  item: RecurringItem,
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
export function yearAhead<T extends RecurringItem>(
  items: readonly T[],
  today: string,
): YearAhead<T> {
  const current = today.slice(0, 7)
  const last = shiftMonth(current, YEAR_AHEAD_MONTHS)
  const charges = items
    .flatMap((item) =>
      renewals(item, today, last).map((date) => ({
        item,
        date,
        amountCents: ownPart(item, item.typicalAmountCents),
      })),
    )
    .filter((charge) => charge.amountCents > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
  const sum = (list: readonly YearAheadCharge<T>[]) =>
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

/** A charged month of the year ahead, as a line of Abonnements (#1878). */
export interface YearLine {
  /** `YYYY-MM`. */
  month: string
  /** « Mars »: twelve months never hold one twice. */
  name: string
  /** Who takes it: « Eau de Paris, Securix Antivirus ». */
  who: string
  totalCents: number
  /** Its bar against the heaviest month's, 0 to 1. */
  share: number
  /** Its bar cut by section, each in its colour. */
  parts: YearPart[]
}

/** What a section takes in a month. */
export interface YearPart {
  key: RecurringSection
  value: number
}

/** A month cut into the sections of its charges, none left empty. */
export const monthParts = ({
  charges,
}: Pick<YearAheadMonth, 'charges'>): YearPart[] =>
  RECURRING_SECTIONS.map((key) => ({
    key,
    value: charges
      .filter(({ item }) => sectionOf(item) === key)
      .reduce((sum, { amountCents }) => sum + amountCents, 0),
  })).filter(({ value }) => value > 0)

/** The months with something to pay, oldest first. */
export function yearLines(year: YearAhead): YearLine[] {
  const charged = year.months.filter((month) => month.totalCents > 0)
  const max = Math.max(1, ...charged.map((month) => month.totalCents))
  return charged.map(({ month, charges, totalCents }) => ({
    month,
    name: formatMonth(month).split(' ')[0],
    who: [...new Set(charges.map(({ item }) => item.name))].join(', '),
    totalCents,
    share: totalCents / max,
    parts: monthParts({ charges }),
  }))
}
