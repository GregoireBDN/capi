import type { MonthReportDto, ReportChangeDto } from './dto/month-close.dto'

export function categoryKey(row: {
  kind: string
  categoryId: string | null
}): string {
  return `${row.kind}:${row.categoryId ?? ''}`
}

/**
 * Figures of a closed month's report that no longer match the data: income,
 * expenses, net, net worth at the month end, and every category total.
 */
export function reportChanges(
  closed: MonthReportDto,
  current: MonthReportDto,
): ReportChangeDto[] {
  const changes: ReportChangeDto[] = []
  const field = (
    name: 'income' | 'expense' | 'net' | 'net_worth',
    closedCents: number | null,
    currentCents: number | null,
  ) => {
    if (closedCents === currentCents) return
    changes.push({
      field: name,
      kind: null,
      categoryId: null,
      name: null,
      closedCents,
      currentCents,
    })
  }
  field('income', closed.flow.incomeCents, current.flow.incomeCents)
  field('expense', closed.flow.expenseCents, current.flow.expenseCents)
  field('net', closed.flow.netCents, current.flow.netCents)
  field('net_worth', closed.netWorthCents, current.netWorthCents)

  const now = new Map(current.categories.map((c) => [categoryKey(c), c]))
  const before = new Map(closed.categories.map((c) => [categoryKey(c), c]))
  for (const key of new Set([...before.keys(), ...now.keys()])) {
    const a = before.get(key)
    const b = now.get(key)
    const closedCents = a?.amountCents ?? 0
    const currentCents = b?.amountCents ?? 0
    if (closedCents === currentCents) continue
    const category = (b ?? a)!
    changes.push({
      field: 'category',
      kind: category.kind,
      categoryId: category.categoryId,
      name: category.name,
      closedCents,
      currentCents,
    })
  }
  return changes
}
