/**
 * The top of « Bilan du mois » and its two other figures (#1900, #1901), for
 * the web page and the phone app: what the month set aside and its bars, the
 * heads of the spending's columns, the estimated investments' total. Read
 * from the report, like `month-review`.
 */

import { formatShortMonth, shiftMonth } from './calendar'
import { rowBar } from './figure-bar'
import type { FigureBar } from './figure-bar'
import { formatSignedWholeEuros, formatWholeEuros } from './money'
import type { ReportCategory } from './month-review'
import { comparedDays } from './period'
import type { MonthPeriod } from './period'

/** Income and expenses as two positive amounts, for the two bars. */
export function monthGap(report: {
  flow: { incomeCents: number; expenseCents: number }
}) {
  return {
    incomeCents: Math.max(report.flow.incomeCents, 0),
    expenseCents: Math.max(-report.flow.expenseCents, 0),
  }
}

/** What a month left (« À faire », #1868): the words of its two bars. */
export function monthLeft(report: { flow: { netCents: number } }) {
  const { netCents } = report.flow
  return {
    label: netCents < 0 ? 'Pris sur l’épargne' : 'Mis de côté',
    cents: Math.abs(netCents),
  }
}

/** A part of the month's thick bar, its words for readers. */
export interface MonthPart {
  /** Spent or saved of what came in; else came in or taken of what left. */
  key: 'spent' | 'saved' | 'earned' | 'taken'
  cents: number
  label: string
}

/**
 * The month's answer (#1900, the owner: « comme Abonnements »): what was set
 * aside out of the income, and one bar cut into what was spent and what was
 * kept. A month that spent more than it earned says what came from the
 * savings, its bar cut into the income and that.
 */
export function monthAnswer(report: {
  flow: { incomeCents: number; expenseCents: number }
}): { label: string; value: string; beside?: string; parts: MonthPart[] } {
  const { incomeCents, expenseCents } = monthGap(report)
  const netCents = incomeCents - expenseCents
  const { label, cents } = monthLeft({ flow: { netCents } })
  const parts: MonthPart[] =
    netCents < 0
      ? [
          { key: 'earned', cents: incomeCents, label: 'Revenus' },
          { key: 'taken', cents, label },
        ]
      : [
          { key: 'spent', cents: expenseCents, label: 'Dépenses' },
          { key: 'saved', cents, label },
        ]
  return {
    label,
    value: formatSignedWholeEuros(netCents),
    beside:
      netCents < 0
        ? `${formatWholeEuros(expenseCents)} dépensés`
        : incomeCents > 0
          ? `sur ${formatWholeEuros(incomeCents)}`
          : undefined,
    parts: parts.filter((part) => part.cents > 0),
  }
}

/** The budgeted categories' spending against their targets; null without one. */
export function monthBudget(report: {
  categories: readonly ReportCategory[]
}): { spentCents: number; targetCents: number; over: boolean } | null {
  const budgeted = report.categories.filter(
    (category) => category.kind === 'expense' && category.targetCents !== null,
  )
  if (budgeted.length === 0) return null
  const spentCents = budgeted.reduce((sum, c) => sum + c.amountCents, 0)
  const targetCents = budgeted.reduce((sum, c) => sum + c.targetCents!, 0)
  return { spentCents, targetCents, over: spentCents > targetCents }
}

/** The budget's thick bar: what was spent in it, what is left at its end. */
export function monthBudgetBar(budget: {
  spentCents: number
  targetCents: number
  over: boolean
}): FigureBar {
  const { spentCents, targetCents, over } = budget
  const bar = rowBar({ doneCents: spentCents, targetCents, over })
  return over
    ? { ...bar, rest: `${formatWholeEuros(spentCents - targetCents)} de trop` }
    : bar
}

/** « Oct. » */
function shortMonthName(month: string): string {
  const name = formatShortMonth(month).replace(/\s\d{4}$/, '')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/**
 * Over the two columns of the spending (#1900): the month before, or its
 * same first days while this one is partial (« 1–13 oct. »), and the month.
 */
export const monthColumns = (month: string, period: MonthPeriod) => ({
  before: comparedDays(period) ?? shortMonthName(shiftMonth(month, -1)),
  now: shortMonthName(month),
})

/** What the estimated investments make together; null for a single one. */
export const estimatedTotal = (
  estimated: readonly { valueCents: number }[],
): number | null =>
  estimated.length > 1
    ? estimated.reduce((total, { valueCents }) => total + valueCents, 0)
    : null
