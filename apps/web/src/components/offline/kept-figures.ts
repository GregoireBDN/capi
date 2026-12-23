import type { QueryClient } from '@tanstack/react-query'
import { transactionsControllerList } from '#/api'
import type {
  DashboardAccountDto,
  EnvelopeDto,
  TransactionDto,
} from '#/api/types.gen'
import {
  dashboardOverviewQuery,
  readTrackedBudgets,
} from '#/components/dashboard'
import { displayLabel } from '@capi/shared/transaction-labels'
import { currentMonth } from '@capi/shared/calendar'
import type {
  KeptBudget,
  KeptFigures,
  KeptOperation,
} from '#/lib/offline/figures'
import { unwrap } from '#/lib/queries'

/** The API's largest page. */
const PAGE = 100

/** Every operation of `month`, the latest first. */
async function readMonth(month: string): Promise<TransactionDto[]> {
  const items: TransactionDto[] = []
  for (let page = 1; ; page += 1) {
    const { items: found, total } = await unwrap(
      transactionsControllerList({
        query: { month, sort: 'date_desc', page, limit: PAGE },
        throwOnError: false,
      }),
    )
    items.push(...found)
    if (found.length === 0 || items.length >= total) return items
  }
}

/** Reads what is kept from the API, as it is now. */
export async function readFigures(
  queryClient: QueryClient,
): Promise<KeptFigures> {
  const month = currentMonth()
  const [overview, budgets, operations] = await Promise.all([
    queryClient.fetchQuery(dashboardOverviewQuery()),
    readTrackedBudgets(queryClient),
    readMonth(month),
  ])
  return {
    at: Date.now(),
    month,
    accounts: checkingOf(overview.accounts),
    budgets: (budgets?.items ?? []).map(budgetOf),
    operations: operations.map(operationOf),
  }
}

// Field by field: a new field of the API is never kept unseen.

export function checkingOf(accounts: readonly DashboardAccountDto[]) {
  return accounts
    .filter(({ type }) => type === 'checking')
    .map(({ id, name, balanceCents }) => ({ id, name, balanceCents }))
}

export function budgetOf(line: EnvelopeDto): KeptBudget {
  return {
    categoryId: line.categoryId,
    name: line.name,
    color: line.color,
    icon: line.icon,
    targetCents: line.targetCents,
    spentCents: line.spentCents,
    remainingCents: line.remainingCents,
    paceCents: line.paceCents,
    aheadOfPace: line.aheadOfPace,
  }
}

export function operationOf(item: TransactionDto): KeptOperation {
  const split = item.splits.length > 0
  const category = split ? null : item.category
  return {
    id: item.id,
    bookingDate: item.bookingDate,
    amountCents: item.amountCents,
    kind: item.kind,
    label: displayLabel(item),
    category: category && {
      name: category.name,
      color: category.color,
      icon: category.icon,
    },
    split,
  }
}
