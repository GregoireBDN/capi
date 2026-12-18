import { type BudgetRow, budgetStatus, percentUsed } from './budget-math'
import { monthOf } from '#/common/calendar'
import {
  type BudgetEnvelopePaidDto,
  type BudgetLineDto,
  type BudgetMonthDto,
  type BudgetPrepaidDto,
  type UnbudgetedCategoryDto,
  UNBUDGETED_TOP_COUNT,
} from './dto/budget.dto'
import { type CategoryInfo, type SpendingRow, sum } from './budget-queries'

/**
 * The expense side of a budget month, built from what was read (#973:
 * split out of `budgets.service.ts`).
 */

/** What one month reads for its expense side. */
export interface MonthRead {
  /** Expense targets in effect. */
  targets: Map<string, BudgetRow & { monthlyTargetCents: number }>
  categories: Map<string, CategoryInfo>
  spending: SpendingRow[]
  prepaid: Map<string, BudgetPrepaidDto[]>
  /** What envelopes paid per category (ADR 0008 §5). */
  paidBy: Map<string | null, BudgetEnvelopePaidDto[]>
}

/** One line per budgeted category, most used first. */
export function budgetLines(read: MonthRead): BudgetLineDto[] {
  const spentBy = new Map(read.spending.map((row) => [row.categoryId, row]))
  const items: BudgetLineDto[] = []
  for (const [categoryId, target] of read.targets) {
    const category = read.categories.get(categoryId)
    if (!category) continue
    const spent = spentBy.get(categoryId)
    const spentCents = spent?.spentCents ?? 0
    const envelopes = read.paidBy.get(categoryId) ?? []
    const envelopePaidCents = sum(envelopes.map((p) => p.paidCents))
    // The envelopes add what they paid to the month's budget (ADR 0008).
    const ownSpentCents = spentCents - envelopePaidCents
    items.push({
      categoryId,
      slug: category.slug,
      name: category.name,
      color: category.color,
      icon: category.icon,
      targetCents: target.monthlyTargetCents,
      effectiveFrom: monthOf(target.effectiveFrom),
      note: target.note,
      tracked: target.tracked ?? false,
      spentCents,
      spentExcludingOneOffsCents: spent?.spentExcludingOneOffsCents ?? 0,
      grossSpentCents: spent?.grossSpentCents ?? 0,
      prepaid: read.prepaid.get(categoryId) ?? [],
      envelopePaidCents,
      envelopes,
      remainingCents: target.monthlyTargetCents - ownSpentCents,
      percentUsed: percentUsed(ownSpentCents, target.monthlyTargetCents),
      status: budgetStatus(ownSpentCents, target.monthlyTargetCents),
    })
  }
  return items.sort(
    (a, b) =>
      b.spentCents / b.targetCents - a.spentCents / a.targetCents ||
      a.name.localeCompare(b.name, 'fr'),
  )
}

/** The month's totals over its budget lines. */
export function lineTotals(
  items: readonly BudgetLineDto[],
): BudgetMonthDto['totals'] {
  const targetCents = sum(items.map((item) => item.targetCents))
  const spentCents = sum(items.map((item) => item.spentCents))
  const envelopePaidCents = sum(items.map((item) => item.envelopePaidCents))
  const ownSpentCents = spentCents - envelopePaidCents
  return {
    targetCents,
    spentCents,
    spentExcludingOneOffsCents: sum(
      items.map((item) => item.spentExcludingOneOffsCents),
    ),
    envelopePaidCents,
    remainingCents: targetCents - ownSpentCents,
    percentUsed: percentUsed(ownSpentCents, targetCents),
    status: targetCents > 0 ? budgetStatus(ownSpentCents, targetCents) : null,
    budgetCount: items.length,
    overCount: items.filter((item) => item.status === 'over').length,
    warningCount: items.filter((item) => item.status === 'warning').length,
  }
}

/** Spending outside the budget lines, largest first. */
export function unbudgeted(read: MonthRead): BudgetMonthDto['unbudgeted'] {
  const rows: UnbudgetedCategoryDto[] = read.spending
    .filter(
      (row) =>
        (row.categoryId === null || !read.targets.has(row.categoryId)) &&
        row.spentCents !== 0,
    )
    .map((row) => {
      const category = row.categoryId
        ? read.categories.get(row.categoryId)
        : undefined
      return {
        categoryId: row.categoryId,
        slug: category?.slug ?? null,
        name: category?.name ?? null,
        color: category?.color ?? null,
        icon: category?.icon ?? null,
        budgetable: category?.kind === 'expense',
        spentCents: row.spentCents,
      }
    })
    .sort((a, b) => b.spentCents - a.spentCents)
  return {
    totalCents: sum(rows.map((row) => row.spentCents)),
    categoryCount: rows.length,
    top: rows
      .filter((row) => row.spentCents > 0)
      .slice(0, UNBUDGETED_TOP_COUNT),
  }
}
