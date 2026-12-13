import { and, eq } from 'drizzle-orm'
import { sealShared } from '#/common/encryption/shared-text'
import { monthStart } from '#/common/calendar'
import { encryptedColumnName } from '#/database/schema/encrypted'
import {
  sharedBudgetMonthsTable,
  sharedBudgetSpendingTable,
} from '#/database/schema'
import { SHARED_LABEL_MAX } from './shared-budgets.schema'
import type { Executor, Side } from './shared-side'

/** The column under the budget's key (#750). */
const SPENDING_LABEL = encryptedColumnName('shared_budget_spending', 'label')

/** A category the user mapped to a line. */
export interface MappedCategory {
  categoryId: string
  lineId: string
  shareDetail: boolean
}

/** One of the user's own expenses, label already shown. */
export interface OwnExpense {
  categoryId: string | null
  bookedOn: string
  amountCents: number
  label: string
}

/** A row of the user's part: per day, or per operation with its label. */
export interface SpendingLine {
  lineId: string
  bookedOn: string
  amountCents: number
  label: string | null
}

/** The month as the user's coverage says it is. */
export interface MonthCoverage {
  status: (typeof sharedBudgetMonthsTable.$inferInsert)['status']
  dataUntil: string | null
}

/**
 * The user's part per line: one row per day, or one per operation with its
 * label for a category whose detail they share. Spent is positive here.
 */
export function spendingLines(
  operations: readonly OwnExpense[],
  mapped: readonly MappedCategory[],
): SpendingLine[] {
  const byCategory = new Map(mapped.map((m) => [m.categoryId, m]))
  const perDay = new Map<string, SpendingLine>()
  const detail: SpendingLine[] = []
  for (const op of operations) {
    const mapping = byCategory.get(op.categoryId!)!
    // The owner's part is negative when spent: positive here.
    const amountCents = -op.amountCents
    if (amountCents === 0) continue
    const { lineId } = mapping
    if (mapping.shareDetail) {
      const label = op.label.slice(0, SHARED_LABEL_MAX)
      detail.push({ lineId, bookedOn: op.bookedOn, amountCents, label })
      continue
    }
    const key = `${lineId}|${op.bookedOn}`
    const day = perDay.get(key)
    if (day) day.amountCents += amountCents
    else
      perDay.set(key, {
        lineId,
        bookedOn: op.bookedOn,
        amountCents,
        label: null,
      })
  }
  return [...[...perDay.values()].filter((d) => d.amountCents !== 0), ...detail]
}

/** Replaces the user's month of a budget with its coverage and spending. */
export async function writeMonth(
  executor: Executor,
  side: Side,
  {
    month,
    coverage,
    spending,
  }: {
    month: string
    coverage: MonthCoverage
    spending: readonly SpendingLine[]
  },
): Promise<void> {
  await executor
    .delete(sharedBudgetMonthsTable)
    .where(
      and(
        eq(sharedBudgetMonthsTable.budgetId, side.budget.id),
        eq(sharedBudgetMonthsTable.memberUserId, side.me),
        eq(sharedBudgetMonthsTable.month, monthStart(month)),
      ),
    )
  const [row] = await executor
    .insert(sharedBudgetMonthsTable)
    .values({ budgetId: side.budget.id, month: monthStart(month), ...coverage })
    .returning({ id: sharedBudgetMonthsTable.id })
  if (spending.length === 0) return
  await executor.insert(sharedBudgetSpendingTable).values(
    spending.map((s) => ({
      budgetId: side.budget.id,
      monthId: row.id,
      ...s,
      label:
        s.label === null
          ? null
          : sealShared(side.budget.id, SPENDING_LABEL, s.label),
    })),
  )
}
