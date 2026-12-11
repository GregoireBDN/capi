import { shiftMonth } from '#/common/calendar'

/** Longest projection: past ten years a reserve is said never full. */
export const RESERVES_HORIZON_MONTHS = 120

export interface ReserveInput {
  id: string
  totalCents: number
  targetCents: number | null
}

export interface ReserveFill {
  id: string
  /** What is still missing to its target; null without a target. */
  remainingCents: number | null
  /** Months of the plan it takes to be full (0 = full now), null = never. */
  monthsToFull: number | null
  /** `YYYY-MM` it will be full by, null = never or past the horizon. */
  fullMonth: string | null
}

/**
 * The plan's waterfall (#996): each month the monthly amount fills the first
 * reserve not full yet, what is left over flows to the next, in the owner's
 * order. A reserve without a target is never full. Pure: a plan only, no
 * money moves.
 *
 * Reserve i is full after ceil(cumulative remaining / monthly) months; a
 * reserve already full is so now. Month k is the end of the k-th month after
 * `currentMonth` (conservative: the current month's savings are not
 * counted, it is often partial).
 */
export function waterfall(
  reserves: readonly ReserveInput[],
  monthlyCents: number | null,
  currentMonth: string,
): ReserveFill[] {
  let cumulative = 0
  let blocked = false
  return reserves.map((reserve) => {
    if (reserve.targetCents === null) {
      blocked = true
      return {
        id: reserve.id,
        remainingCents: null,
        monthsToFull: null,
        fullMonth: null,
      }
    }
    const remainingCents = Math.max(0, reserve.targetCents - reserve.totalCents)
    if (remainingCents === 0) {
      return {
        id: reserve.id,
        remainingCents,
        monthsToFull: 0,
        fullMonth: currentMonth,
      }
    }
    cumulative += remainingCents
    if (blocked || monthlyCents === null || monthlyCents <= 0) {
      return {
        id: reserve.id,
        remainingCents,
        monthsToFull: null,
        fullMonth: null,
      }
    }
    const months = Math.ceil(cumulative / monthlyCents)
    if (months > RESERVES_HORIZON_MONTHS) {
      return {
        id: reserve.id,
        remainingCents,
        monthsToFull: null,
        fullMonth: null,
      }
    }
    return {
      id: reserve.id,
      remainingCents,
      monthsToFull: months,
      fullMonth: shiftMonth(currentMonth, months),
    }
  })
}

/**
 * The owner's order: the ids he saved first (unknown ones dropped), then the
 * others as given (by due date), reserves without a target always last.
 */
export function orderReserves<
  T extends { id: string; targetCents: number | null },
>(reserves: readonly T[], savedOrder: readonly string[]): T[] {
  const rank = new Map(savedOrder.map((id, index) => [id, index]))
  const indexed = reserves.map((reserve, index) => ({ reserve, index }))
  indexed.sort((a, b) => {
    const noTargetA = a.reserve.targetCents === null ? 1 : 0
    const noTargetB = b.reserve.targetCents === null ? 1 : 0
    if (noTargetA !== noTargetB) return noTargetA - noTargetB
    const rankA = rank.get(a.reserve.id) ?? Number.MAX_SAFE_INTEGER
    const rankB = rank.get(b.reserve.id) ?? Number.MAX_SAFE_INTEGER
    if (rankA !== rankB) return rankA - rankB
    return a.index - b.index
  })
  return indexed.map(({ reserve }) => reserve)
}
