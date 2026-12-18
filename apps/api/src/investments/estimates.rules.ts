import { daysBetween, monthEnd, shiftMonth } from '#/common/calendar'
import type { AccountType } from '#/database/schema/domain-enums'
import type { LinkedFlow } from './performance'

/**
 * Estimated month-end values (#939): an investment account whose owner puts
 * no money in has nothing new to report, yet every month close asks for its
 * value. These pure rules say which month ends get an estimate and what it
 * is; `estimates.ts` stores them as `estimated` snapshots.
 *
 * - Only after the account's latest real value (a statement, a typed value,
 *   the lines' value), on the month ends already past, at most
 *   `MAX_ESTIMATED_MONTHS` of them: past that, the month close asks again.
 * - A life insurance or employee savings grows at its own pace: the yearly
 *   rate between its last two real values, the money paid in between left
 *   out, capped at ±`MAX_YEARLY_RATE_PERCENT` %, none when they are less
 *   than `MIN_RATE_DAYS` apart (no second value: 0 %).
 * - A PEA or a compte-titres keeps its last value: its lines × the latest
 *   known price, unchanged until a price arrives (no public price source).
 * - Money paid in (or taken out) by a linked bank transfer after the latest
 *   value is added on its day, not grown; an estimate is never below zero.
 *
 * Integer cents only: the growth is simple interest, a ratio of integers
 * rounded half to even once.
 */

/** Month ends estimated after the latest real value, at most. */
export const MAX_ESTIMATED_MONTHS = 12
/** The yearly pace is capped at ± this many percent. */
export const MAX_YEARLY_RATE_PERCENT = 10n
/** Two real values closer than this give no pace (too noisy). */
export const MIN_RATE_DAYS = 28

/** The types whose value grows at their own pace. */
const GROWING_TYPES: readonly AccountType[] = [
  'life_insurance',
  'employee_savings',
]

/** One real value of the account (never an estimate). */
export interface RealValue {
  date: string
  valueCents: number
  contributionsCents: number | null
}

export interface EstimateInput {
  type: AccountType
  /** The account's real values, any order. */
  values: readonly RealValue[]
  /** The bank transfers linked to it (#296). */
  flows: readonly LinkedFlow[]
  /** Today, Europe/Paris: only the month ends before it are estimated. */
  today: string
}

export interface Estimate {
  date: string
  valueCents: number
}

/** A yearly rate as a ratio of integers: `num / den` per year. */
interface Rate {
  num: bigint
  den: bigint
}

const ZERO_RATE: Rate = { num: 0n, den: 1n }

/** The month ends to estimate and their values, oldest first. */
export function estimateMonthEnds(input: EstimateInput): Estimate[] {
  const values = [...input.values].sort((a, b) => a.date.localeCompare(b.date))
  const last = values.at(-1)
  if (!last) return []
  const rate = GROWING_TYPES.includes(input.type)
    ? yearlyRate(values.at(-2), last, input.flows)
    : ZERO_RATE
  return monthEndsAfter(last.date, input.today).map((date) => ({
    date,
    // A value is never below zero.
    valueCents: Math.max(
      0,
      last.valueCents +
        growth(last.valueCents, rate, daysBetween(last.date, date)) +
        flowsBetween(input.flows, last.date, date),
    ),
  }))
}

/** The month ends after `after` and before `today`, at most 12. */
export function monthEndsAfter(after: string, today: string): string[] {
  const ends: string[] = []
  let month = after.slice(0, 7)
  if (monthEnd(month) <= after) month = shiftMonth(month, 1)
  while (ends.length < MAX_ESTIMATED_MONTHS && monthEnd(month) < today) {
    ends.push(monthEnd(month))
    month = shiftMonth(month, 1)
  }
  return ends
}

/**
 * The pace between two real values, the money paid in between left out:
 * the invested amounts typed on both values when they have them, else the
 * linked transfers between their days.
 */
export function yearlyRate(
  previous: RealValue | undefined,
  last: RealValue,
  flows: readonly LinkedFlow[],
): Rate {
  if (!previous || previous.valueCents <= 0) return ZERO_RATE
  const days = daysBetween(previous.date, last.date)
  if (days < MIN_RATE_DAYS) return ZERO_RATE
  const paidIn =
    previous.contributionsCents !== null && last.contributionsCents !== null
      ? last.contributionsCents - previous.contributionsCents
      : flowsBetween(flows, previous.date, last.date)
  const gain = BigInt(last.valueCents - previous.valueCents - paidIn)
  const num = gain * 365n
  const den = BigInt(previous.valueCents) * BigInt(days)
  // Capped at ± MAX_YEARLY_RATE_PERCENT / 100.
  const cap = MAX_YEARLY_RATE_PERCENT * den
  if (num * 100n > cap) return { num: MAX_YEARLY_RATE_PERCENT, den: 100n }
  if (num * 100n < -cap) return { num: -MAX_YEARLY_RATE_PERCENT, den: 100n }
  return { num, den }
}

/** `cents × rate × days / 365`, rounded half to even. */
function growth(cents: number, rate: Rate, days: number): number {
  if (rate.num === 0n || days <= 0) return 0
  return Number(
    divideHalfEven(BigInt(cents) * rate.num * BigInt(days), rate.den * 365n),
  )
}

/** The linked transfers booked after `from`, up to `to`. */
function flowsBetween(
  flows: readonly LinkedFlow[],
  from: string,
  to: string,
): number {
  return flows
    .filter((flow) => flow.date > from && flow.date <= to)
    .reduce((sum, flow) => sum + (flow.amountCents ?? 0), 0)
}

/** `a / b` rounded half to even, `b` > 0. */
export function divideHalfEven(a: bigint, b: bigint): bigint {
  const negative = a < 0n
  const abs = negative ? -a : a
  let q = abs / b
  const r2 = (abs % b) * 2n
  if (r2 > b || (r2 === b && q % 2n === 1n)) q += 1n
  return negative ? -q : q
}
