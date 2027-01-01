import { formatWholeEuros } from './money'
import { FAMILY_COLORS } from './palette'

/** What these rules read of a reserve of the plan (`ReserveDto`). */
export interface ReserveLine {
  name: string
  totalCents: number
  targetCents: number | null
  plannedCents: number
  monthsToFull: number | null
  fullMonth: string | null
}

const monthOnly = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/**
 * When a jar is full, in as few letters as fit under it (#996): « mars »
 * this year, « mars 28 » a later one, « Plein » when it is, « — » never.
 */
export function fullText(
  reserve: Pick<ReserveLine, 'monthsToFull' | 'fullMonth'>,
  currentMonth: string,
): string {
  if (reserve.monthsToFull === 0) return 'Plein'
  if (reserve.fullMonth === null) return '—'
  const [year, month] = reserve.fullMonth.split('-').map(Number)
  const text = monthOnly
    .format(new Date(Date.UTC(year, month - 1, 1)))
    .replace(/\.$/, '')
  return year === Number(currentMonth.slice(0, 4))
    ? text
    : `${text} ${String(year).slice(2)}`
}

/** How far a jar is filled, 0 to 1 (empty without a target). */
export function fillRatio(
  reserve: Pick<ReserveLine, 'totalCents' | 'targetCents'>,
): number {
  if (reserve.targetCents === null || reserve.targetCents <= 0) return 0
  return Math.min(Math.max(reserve.totalCents / reserve.targetCents, 0), 1)
}

/**
 * A reserve's thick bar (« Les montants dans la barre », the owner,
 * 2027-01-01): what it holds is written in the solid part when there is
 * one, else in the pale one; the pale part says the month it arrives and its
 * target, and is gone once full.
 */
export function reserveBar(
  reserve: Omit<ReserveLine, 'name'> & { late: boolean },
  currentMonth: string,
) {
  const full = reserve.monthsToFull === 0
  const ratio = fillRatio(reserve)
  const arrives =
    reserve.fullMonth !== null && !full && reserve.plannedCents > 0
  return {
    held: formatWholeEuros(reserve.totalCents),
    target:
      reserve.targetCents === null
        ? null
        : formatWholeEuros(reserve.targetCents),
    /** Its share of the bar; null without a solid part. */
    solid: full ? 1 : ratio > 0 ? ratio : null,
    /** Its share of the bar; null once full. */
    pale: full ? null : 1 - ratio,
    when: arrives ? fullText(reserve, currentMonth) : null,
    late: arrives && reserve.late,
  }
}

/** Months of expenses a cushion holds, « 2,2 », or null when unknown. */
export function cushionMonths(
  totalCents: number,
  averageExpenseCents: number | null,
): string | null {
  if (averageExpenseCents === null || averageExpenseCents <= 0) return null
  return (
    Math.floor((totalCents / averageExpenseCents) * 10) / 10
  ).toLocaleString('fr-FR', { maximumFractionDigits: 1 })
}

/** The cushion's first target: three months of expenses, in whole hundreds. */
export const CUSHION_MONTHS = 3

export function cushionTarget(
  averageExpenseCents: number | null,
): number | null {
  if (averageExpenseCents === null || averageExpenseCents <= 0) return null
  return Math.ceil((averageExpenseCents * CUSHION_MONTHS) / 100_00) * 100_00
}

/**
 * The cushion in months (#996 « Matelas »): how many it covers, and how
 * many it aims at (its target in months of expenses, else three).
 */
export function cushionSpan(
  totalCents: number,
  targetCents: number | null,
  averageExpenseCents: number | null,
): { covered: number; aimed: number } | null {
  if (averageExpenseCents === null || averageExpenseCents <= 0) return null
  const aimed =
    targetCents !== null && targetCents > 0
      ? Math.max(1, Math.round(targetCents / averageExpenseCents))
      : CUSHION_MONTHS
  return { covered: Math.max(0, totalCents / averageExpenseCents), aimed }
}

/** The cushion's look when Réserves makes it. */
export const CUSHION = {
  name: 'Matelas',
  icon: 'shield',
  color: FAMILY_COLORS.savings,
} as const

/** « De côté », the page's big figure: what all the reserves hold. */
export function heldCents(reserves: readonly { totalCents: number }[]): number {
  return reserves.reduce((sum, r) => sum + Math.max(r.totalCents, 0), 0)
}

/**
 * The reserves whose place in the plan can change: those with a target, the
 * others stay last (they are never full). None to move alone.
 */
export function movableReserves<T extends { targetCents: number | null }>(
  reserves: readonly T[],
): T[] {
  const movable = reserves.filter((r) => r.targetCents !== null)
  return movable.length > 1 ? movable : []
}

/** A reserve's part of the month: « +102 € », « 0 € » for nothing, null when full. */
export function monthPart(
  reserve: Pick<ReserveLine, 'monthsToFull' | 'plannedCents'>,
): string | null {
  if (reserve.monthsToFull === 0) return null
  return reserve.plannedCents > 0
    ? `+${formatWholeEuros(reserve.plannedCents)}`
    : formatWholeEuros(0)
}

/** What a screen reader hears for a reserve's card. */
export function reserveLabel(
  reserve: ReserveLine,
  currentMonth: string,
): string {
  const full = reserve.monthsToFull === 0
  const held = formatWholeEuros(reserve.totalCents)
  const target =
    reserve.targetCents === null ? null : formatWholeEuros(reserve.targetCents)
  return [
    reserve.name,
    target ? `${held} sur ${target}` : held,
    full
      ? 'plein'
      : reserve.plannedCents > 0
        ? `${formatWholeEuros(reserve.plannedCents)} par mois`
        : 'rien par mois',
    reserve.fullMonth && !full
      ? `plein en ${fullText(reserve, currentMonth)}`
      : null,
  ]
    .filter(Boolean)
    .join(', ')
}
