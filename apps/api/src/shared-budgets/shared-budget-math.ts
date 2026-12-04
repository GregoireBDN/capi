import type { PeriodStatus } from '#/coverage/period'

/** Share of a target from which a line is flagged (same rule as budgets). */
export const SHARED_WARNING_THRESHOLD = 0.8

export type Member = 'me' | 'partner'

export type SharedLineStatus = 'under' | 'warning' | 'over'

/** One member's month as they last wrote it, or null when never written. */
export interface MemberMonth {
  status: PeriodStatus
  dataUntil: string | null
}

export interface SpendingRow {
  member: Member
  lineId: string
  bookedOn: string
  /** Positive when spent (a refund is negative). */
  amountCents: number
}

export interface LineTarget {
  lineId: string
  targetCents: number
}

export interface LineFigures {
  lineId: string
  targetCents: number
  meCents: number
  partnerCents: number
  spentCents: number
  /** Both members through `comparedThrough`, null when the month is whole. */
  comparedCents: number | null
  /** The target at an even pace through `comparedThrough`, null likewise. */
  paceCents: number | null
  status: SharedLineStatus
}

/**
 * The day both members' months are known through (#562, like for like): null
 * when every member's month is complete; the earliest day of a partial month
 * otherwise. A member with nothing for the month (empty, or never written)
 * is shown apart and does not hold the other back.
 */
export function comparedThrough(
  months: readonly (MemberMonth | null)[],
): number | null {
  const days = months
    .filter((m): m is MemberMonth => m?.status === 'partial')
    .map((m) => Number(m.dataUntil!.slice(8, 10)))
  return days.length === 0 ? null : Math.min(...days)
}

export function lineStatus(
  targetCents: number,
  spentCents: number,
  comparedCents: number | null,
  paceCents: number | null,
): SharedLineStatus {
  if (spentCents > targetCents) return 'over'
  if (spentCents >= targetCents * SHARED_WARNING_THRESHOLD) return 'warning'
  // A partial month: ahead of the even pace on the days both know.
  if (comparedCents !== null && paceCents !== null && comparedCents > paceCents)
    return 'warning'
  return 'under'
}

/**
 * Each line's figures for a month: what each member spent in their mapped
 * categories, the total against the target, and, in a partial month, both
 * members through the same day against the target at an even pace.
 */
export function lineFigures(
  targets: readonly LineTarget[],
  spending: readonly SpendingRow[],
  through: number | null,
  daysInMonth: number,
): LineFigures[] {
  return targets.map(({ lineId, targetCents }) => {
    const rows = spending.filter((row) => row.lineId === lineId)
    const sum = (filter: (row: SpendingRow) => boolean) =>
      rows.filter(filter).reduce((total, row) => total + row.amountCents, 0)
    const meCents = sum((row) => row.member === 'me')
    const partnerCents = sum((row) => row.member === 'partner')
    const spentCents = meCents + partnerCents
    const comparedCents =
      through === null
        ? null
        : sum((row) => Number(row.bookedOn.slice(8, 10)) <= through)
    const paceCents =
      through === null
        ? null
        : Math.round((targetCents * through) / daysInMonth)
    return {
      lineId,
      targetCents,
      meCents,
      partnerCents,
      spentCents,
      comparedCents,
      paceCents,
      status: lineStatus(targetCents, spentCents, comparedCents, paceCents),
    }
  })
}
