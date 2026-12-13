import type { ReserveDto } from '#/api/types.gen'

const monthOnly = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/**
 * When a jar is full, in as few letters as fit under it (#996): « mars »
 * this year, « mars 28 » a later one, « Plein » when it is, « — » never.
 */
export function fullText(reserve: ReserveDto, currentMonth: string): string {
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
export function fillRatio(reserve: ReserveDto): number {
  if (reserve.targetCents === null || reserve.targetCents <= 0) return 0
  return Math.min(Math.max(reserve.totalCents / reserve.targetCents, 0), 1)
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

const monthLong = new Intl.DateTimeFormat('fr-FR', {
  month: 'long',
  timeZone: 'UTC',
})

/** `2026-12` → « Décembre ». */
export function monthName(month: string): string {
  const [year, number] = month.split('-').map(Number)
  const text = monthLong.format(new Date(Date.UTC(year, number - 1, 1)))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** `2026-12` → « d », the letter under a bar of the history. */
export function monthInitial(month: string): string {
  return monthName(month).charAt(0).toLowerCase()
}

/** A share as « 18 % ». */
export function formatRate(rate: number): string {
  return `${Math.round(rate * 100)} %`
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

const monthAbbr = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})

/** `2026-11` → « nov. », the month of the last « mis de côté » pill. */
export function monthShort(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return monthAbbr.format(new Date(Date.UTC(year, number - 1, 1)))
}
