import { type BudgetRow, budgetStatus, targetsInEffect } from './budget-math'
import type { BudgetHistoryDto } from './dto/budget-pages.dto'
import {
  type CategoryInfo,
  type IncomeRow,
  ofKind,
  type SpendingRow,
  sum,
} from './budget-queries'

/**
 * The months of the budget history page, built from what was read (#973:
 * split out of `budgets.service.ts`).
 */

type Targets = Map<string, BudgetRow & { monthlyTargetCents: number }>

/** What one history reads, by month. */
interface HistoryData {
  months: string[]
  categories: Map<string, CategoryInfo>
  /** Expense targets in effect each month. */
  targetsByMonth: Map<string, Targets>
  /** Planned income lines in effect each month. */
  plannedByMonth: Map<string, Targets>
  spentIn: (month: string, categoryId: string) => number
  receivedIn: (month: string, categoryId: string) => number
}

/** Rows keyed by month and category, read as a lookup (0 when absent). */
function byMonthAndCategory<
  T extends { month: string; categoryId: string | null },
>(
  rows: readonly T[],
  value: (row: T) => number,
): (month: string, categoryId: string) => number {
  const map = new Map(
    rows.map((row) => [`${row.month}|${row.categoryId}`, value(row)]),
  )
  return (month, categoryId) => map.get(`${month}|${categoryId}`) ?? 0
}

/** The categories with a line in at least one of the months, by name. */
function inAnyMonth(
  byMonth: Map<string, Targets>,
  categories: Map<string, CategoryInfo>,
): CategoryInfo[] {
  const ids = new Set<string>()
  for (const lines of byMonth.values()) {
    for (const categoryId of lines.keys()) ids.add(categoryId)
  }
  return [...ids]
    .flatMap((categoryId) => {
      const category = categories.get(categoryId)
      return category ? [category] : []
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

function categoryHeader(category: CategoryInfo) {
  return {
    categoryId: category.id,
    slug: category.slug,
    name: category.name,
    color: category.color,
    icon: category.icon,
  }
}

function expenseCategories(data: HistoryData): BudgetHistoryDto['categories'] {
  return inAnyMonth(data.targetsByMonth, data.categories).map((category) => ({
    ...categoryHeader(category),
    months: data.months.map((month) => {
      const target =
        data.targetsByMonth.get(month)!.get(category.id)?.monthlyTargetCents ??
        null
      const spentCents = data.spentIn(month, category.id)
      return {
        month,
        targetCents: target,
        spentCents,
        status: target === null ? null : budgetStatus(spentCents, target),
      }
    }),
  }))
}

function incomeCategories(data: HistoryData): BudgetHistoryDto['income'] {
  return inAnyMonth(data.plannedByMonth, data.categories).map((category) => ({
    ...categoryHeader(category),
    months: data.months.map((month) => ({
      month,
      plannedCents:
        data.plannedByMonth.get(month)!.get(category.id)?.monthlyTargetCents ??
        null,
      receivedCents: data.receivedIn(month, category.id),
    })),
  }))
}

function monthTotals(data: HistoryData): BudgetHistoryDto['totals'] {
  return data.months.map((month) => {
    const targets = [...data.targetsByMonth.get(month)!.values()]
    const targetCents = sum(targets.map((t) => t.monthlyTargetCents))
    const spentCents = sum(
      targets.map((t) => data.spentIn(month, t.categoryId)),
    )
    const lines = [...data.plannedByMonth.get(month)!.values()]
    const plannedIncomeCents = sum(lines.map((l) => l.monthlyTargetCents))
    return {
      month,
      targetCents,
      spentCents,
      status: targetCents > 0 ? budgetStatus(spentCents, targetCents) : null,
      plannedIncomeCents,
      receivedIncomeCents: sum(
        lines.map((l) => data.receivedIn(month, l.categoryId)),
      ),
      plannedSavingsCents:
        lines.length > 0 ? plannedIncomeCents - targetCents : null,
    }
  })
}

/** What was read for the history of `months`. */
export interface HistoryRead {
  rows: BudgetRow[]
  spending: SpendingRow[]
  categories: Map<string, CategoryInfo>
  income: IncomeRow[]
}

/**
 * Target and spending per month, for every category budgeted in at least
 * one of `months`, and the same for planned income.
 */
export function buildHistory(
  months: string[],
  read: HistoryRead,
): BudgetHistoryDto {
  const inEffect = new Map(
    months.map((month) => [month, targetsInEffect(read.rows, month)]),
  )
  const kindByMonth = (kind: 'expense' | 'income') =>
    new Map(
      months.map((month) => [
        month,
        ofKind(inEffect.get(month)!, read.categories, kind),
      ]),
    )
  const data: HistoryData = {
    months,
    categories: read.categories,
    targetsByMonth: kindByMonth('expense'),
    plannedByMonth: kindByMonth('income'),
    spentIn: byMonthAndCategory(read.spending, (row) => row.spentCents),
    receivedIn: byMonthAndCategory(read.income, (row) => row.receivedCents),
  }
  return {
    months,
    categories: expenseCategories(data),
    income: incomeCategories(data),
    totals: monthTotals(data),
  }
}
