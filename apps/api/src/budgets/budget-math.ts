import type { BudgetStatus } from './dto/budget.dto'
import { monthStart } from '#/common/calendar'

/**
 * Pure budget arithmetic, in integer cents: no floats until the rounded
 * percentage.
 */

/**
 * `over` above 100 % of the target, `warning` from 80 % to 100 % included,
 * `ok` below. Compared in integers (`spent × 5 ≥ target × 4` ⇔ ≥ 80 %).
 */
export function budgetStatus(
  spentCents: number,
  targetCents: number,
): BudgetStatus {
  if (spentCents > targetCents) return 'over'
  if (spentCents * 5 >= targetCents * 4) return 'warning'
  return 'ok'
}

/** Spent / target × 100 with one decimal; 0 without a target. */
export function percentUsed(spentCents: number, targetCents: number): number {
  if (targetCents <= 0) return 0
  return Math.round((spentCents * 1000) / targetCents) / 10
}

/** Rounds cents to the nearest whole euro (half up), still in cents. */
export function roundToEuro(cents: number): number {
  return Math.round(cents / 100) * 100
}

/** A budget target, as the resolution needs it. */
export interface TargetRow {
  categoryId: string
  /** `YYYY-MM-01`. */
  effectiveFrom: string
  /** Null = budget ended from `effectiveFrom` on. */
  monthlyTargetCents: number | null
}

/** A stored budget row. */
export interface BudgetRow extends TargetRow {
  id: string
  note: string | null
  /** Envelope followed during the month; absent where it does not matter. */
  tracked?: boolean
}

/**
 * The row in effect for each category in `month`: the latest `effectiveFrom`
 * on or before the month's first day. Categories whose row in effect ends
 * the budget (null target) are left out.
 */
export function targetsInEffect<T extends TargetRow>(
  rows: readonly T[],
  month: string,
): Map<string, T & { monthlyTargetCents: number }> {
  const start = monthStart(month)
  const latest = new Map<string, T>()
  for (const row of rows) {
    if (row.effectiveFrom > start) continue
    const current = latest.get(row.categoryId)
    if (!current || row.effectiveFrom > current.effectiveFrom) {
      latest.set(row.categoryId, row)
    }
  }
  const result = new Map<string, T & { monthlyTargetCents: number }>()
  for (const [categoryId, row] of latest) {
    if (row.monthlyTargetCents !== null) {
      result.set(categoryId, {
        ...row,
        monthlyTargetCents: row.monthlyTargetCents,
      })
    }
  }
  return result
}

/**
 * Share of `targetCents` matching `day` days out of `daysInMonth`, rounded to
 * the cent (half up): where spending would be if it went at an even pace.
 */
export function paceCents(
  targetCents: number,
  day: number,
  daysInMonth: number,
): number {
  return Math.round((targetCents * day) / daysInMonth)
}

/** Within this many cents of the pace, the month is « dans le rythme ». */
const ON_PACE_CENTS = 1_000

/**
 * The month's spending against an even pace, read up to `day` (its last
 * known day: like for like with a partial month), as the dashboard reads
 * it (web `components/dashboard/glance.ts`): `ahead` when spending runs at
 * least `ON_PACE_CENTS` faster, without being over the target yet.
 */
export function budgetPace({
  targetCents,
  spentCents,
  day,
  daysInMonth,
}: {
  targetCents: number
  spentCents: number
  day: number
  daysInMonth: number
}): { paceCents: number; state: 'under' | 'on' | 'ahead' | 'over' } {
  const known = Math.max(0, Math.min(day, daysInMonth))
  const pace = daysInMonth > 0 ? paceCents(targetCents, known, daysInMonth) : 0
  const ahead = spentCents - pace
  const state =
    spentCents > targetCents
      ? 'over'
      : Math.abs(ahead) < ON_PACE_CENTS
        ? 'on'
        : ahead < 0
          ? 'under'
          : 'ahead'
  return { paceCents: pace, state }
}
