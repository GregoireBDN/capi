import { addDays } from '#/common/calendar'
import { divideHalfEven } from '#/common/decimal'
import type { BalancePoint } from './balance-history'

/** A yearly rate and the first day it applies. */
export interface RateFrom {
  effectiveFrom: string
  /** Basis points: 170 = 1,7 %. */
  bps: number
}

/** A year's interest, in cents, before tax. */
export interface YearInterest {
  /** From the half-months already over. */
  earnedCents: number
  /** Until 31 December, if the balance and the rates stay as they are. */
  upcomingCents: number
  /** What the bank pays on 31 December: always the two others' sum. */
  totalCents: number
}

interface HalfMonth {
  start: string
  end: string
}

/** Banks count a year as 24 half-months, whatever their length. */
const HALF_MONTHS = 24

/** Basis points in the whole. */
const WHOLE_BPS = 10_000

/** The 24 half-months of a year: from the 1st to the 15th, then the rest. */
export function halfMonths(year: number): HalfMonth[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`
    const next =
      index === 11
        ? `${year + 1}-01-01`
        : `${year}-${String(index + 2).padStart(2, '0')}-01`
    return [
      { start: `${month}-01`, end: `${month}-15` },
      { start: `${month}-16`, end: addDays(next, -1) },
    ]
  }).flat()
}

/** The rate of a day: the latest one that applies on it, if any. */
export function rateOn(rates: readonly RateFrom[], day: string): number | null {
  let found: RateFrom | null = null
  for (const rate of rates) {
    if (rate.effectiveFrom > day) continue
    if (found === null || rate.effectiveFrom > found.effectiveFrom) found = rate
  }
  return found?.bps ?? null
}

/**
 * The interest of a savings account over the year of `today`, as banks count it
 * (« règle des quinzaines »): a half-month pays on the lowest balance from
 * the eve of its first day to its last one, so money put in counts from the
 * next half-month and money taken out stops counting at once. Each pays a
 * 24th of the yearly rate of its first day; the sum is rounded once.
 *
 * `points` are the end-of-day balances from the eve of the year to its last
 * day, the days to come carrying today's. A half-month without a balance on
 * its eve (the account was not followed yet) or without a rate pays nothing.
 *
 * Pure: the result holds amounts and must never be logged.
 */
export function yearInterest(
  points: readonly BalancePoint[],
  rates: readonly RateFrom[],
  today: string,
): YearInterest {
  const balances = new Map(points.map((p) => [p.date, p.balanceCents]))
  let earned = 0n
  let total = 0n
  for (const half of halfMonths(Number(today.slice(0, 4)))) {
    const bps = rateOn(rates, half.start)
    const lowest = lowestBalance(balances, half)
    if (bps === null || lowest === null || lowest <= 0) continue
    const weight = BigInt(lowest) * BigInt(bps)
    total += weight
    if (half.end < today) earned += weight
  }
  const scale = BigInt(HALF_MONTHS * WHOLE_BPS)
  const totalCents = Number(divideHalfEven(total, scale))
  const earnedCents = Number(divideHalfEven(earned, scale))
  return { earnedCents, upcomingCents: totalCents - earnedCents, totalCents }
}

function lowestBalance(
  balances: ReadonlyMap<string, number>,
  half: HalfMonth,
): number | null {
  const eve = balances.get(addDays(half.start, -1))
  if (eve === undefined) return null
  let lowest = eve
  for (let day = half.start; day <= half.end; day = addDays(day, 1)) {
    lowest = Math.min(lowest, balances.get(day) ?? lowest)
  }
  return lowest
}
