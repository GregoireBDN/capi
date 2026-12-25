import type { QueryClient } from '@tanstack/react-query'
import { transactionsControllerList } from '#/api'
import type { TransactionDto } from '#/api/types.gen'
import {
  dashboardOverviewQuery,
  readTrackedBudgets,
} from '#/components/dashboard'
import { budgetOf, checkingOf, operationOf } from '@capi/shared/offline-figures'
import { currentMonth } from '@capi/shared/calendar'
import type { KeptFigures } from '#/lib/offline/figures'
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
