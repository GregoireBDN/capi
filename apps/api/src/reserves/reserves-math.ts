import { shiftMonth } from '#/common/calendar'

/** Longest projection: past ten years a reserve is said never full. */
export const RESERVES_HORIZON_MONTHS = 120

export interface ReserveInput {
  id: string
  totalCents: number
  targetCents: number | null
  /** What the owner gives it each month (#996 « Répartition »); null = none. */
  monthlyCents?: number | null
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
 * The plan month by month (#996): each month the monthly amount first pays
 * every reserve its own share (« Répartition »), in order while it lasts,
 * each at most what it still misses; what is left over flows into the
 * first reserve not full, then the next (the waterfall). A reserve without
 * a target is never full. Pure: a plan only, no money moves.
 *
 * Month k is the end of the k-th month after `currentMonth` (conservative:
 * the current month's savings are not counted, it is often partial).
 */
export function waterfall(
  reserves: readonly ReserveInput[],
  monthlyCents: number | null,
  currentMonth: string,
): ReserveFill[] {
  const remaining = reserves.map((r) =>
    r.targetCents === null ? null : Math.max(0, r.targetCents - r.totalCents),
  )
  const months: (number | null)[] = remaining.map((left) =>
    left === 0 ? 0 : null,
  )
  const left = remaining.map((r) => r ?? 0)
  const open = () => remaining.some((r, i) => r !== null && months[i] === null)

  if (monthlyCents !== null && monthlyCents > 0) {
    for (let k = 1; k <= RESERVES_HORIZON_MONTHS && open(); k++) {
      let pool = monthlyCents
      // Each reserve's own share first, in order.
      reserves.forEach((reserve, i) => {
        const share = Math.max(0, reserve.monthlyCents ?? 0)
        if (share === 0 || pool === 0 || months[i] !== null) return
        const give =
          remaining[i] === null
            ? Math.min(share, pool)
            : Math.min(share, pool, left[i])
        pool -= give
        if (remaining[i] !== null) left[i] -= give
      })
      // The rest down the waterfall.
      reserves.forEach((_, i) => {
        if (pool === 0 || remaining[i] === null || months[i] !== null) return
        const give = Math.min(pool, left[i])
        pool -= give
        left[i] -= give
      })
      reserves.forEach((_, i) => {
        if (remaining[i] !== null && months[i] === null && left[i] === 0) {
          months[i] = k
        }
      })
    }
  }

  return reserves.map((reserve, i) => ({
    id: reserve.id,
    remainingCents: remaining[i],
    monthsToFull: months[i],
    fullMonth: months[i] === null ? null : shiftMonth(currentMonth, months[i]!),
  }))
}

/** One past month of savings against the plan's monthly amount. */
export interface MonthSaved {
  month: string
  savedCents: number
  complete: boolean
}

/**
 * Months in a row the plan's amount was saved (#996 « Ce mois »): counted
 * back from the last complete month, a partial month left out (statements
 * come by hand); none without a positive amount.
 */
export function savingStreak(
  months: readonly MonthSaved[],
  monthlyCents: number | null,
): number {
  if (monthlyCents === null || monthlyCents <= 0) return 0
  const complete = months.filter((m) => m.complete)
  let streak = 0
  for (let i = complete.length - 1; i >= 0; i--) {
    if (complete[i].savedCents < monthlyCents) break
    streak++
  }
  return streak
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
