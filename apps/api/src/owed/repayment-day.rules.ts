/**
 * The day a contact usually repays (#1245, the owner: « remboursement
 * automatique »), learned from the transfers linked as their repayments
 * instead of being typed. Pure, no I/O.
 */

/** How many of the latest repayments the day is learned from. */
export const LEARNED_FROM = 6

/**
 * The median day of the month of the latest repayments (`YYYY-MM-DD`, any
 * order), the lower one of the two middles; null when there is none (the
 * month end is then used). A day past a short month's end is already
 * brought back to it where the day is used (`expectedDay`).
 */
export function learnedRepaymentDay(dates: readonly string[]): number | null {
  const days = [...new Set(dates)]
    .sort()
    .slice(-LEARNED_FROM)
    .map((date) => Number(date.slice(8, 10)))
    .sort((a, b) => a - b)
  if (days.length === 0) return null
  return days[Math.floor((days.length - 1) / 2)]
}

/**
 * The day used for a contact's expected repayments: the learned one when
 * they have repaid before, else the one set by hand, else none.
 */
export function repaymentDayOf(
  learned: number | null | undefined,
  typed: number | null,
): number | null {
  return learned ?? typed
}
