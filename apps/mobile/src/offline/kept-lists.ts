import { currentMonth } from '@capi/shared/calendar'
import { pickLines } from '@capi/shared/dashboard'
import {
  addListsOf,
  budgetOf,
  checkingOf,
  FIGURES_FRESH_MS,
  operationOf,
} from '@capi/shared/offline-figures'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { suggestionsQuery } from '#/add/queries'
import { transactionsControllerList } from '#/api'
import type { TransactionDto } from '#/api/types.gen'
import { readKept, saveKept } from '#/lib/offline/phone'
import type { KeptLists } from '#/lib/offline/phone'
import {
  accountsQuery,
  budgetsQuery,
  categoriesQuery,
  dataOf,
  layoutQuery,
  onMoved,
  overviewQuery,
  queryClient,
} from '#/lib/queries'

/** The API's largest page. */
const PAGE = 100
/** After the screen's own requests, or a change's. */
const FIRST_MS = 1_000
const SETTLED_MS = 2_000

async function readNames(): Promise<KeptLists> {
  const [categories, accounts, expense, income] = await Promise.all([
    queryClient.fetchQuery(categoriesQuery),
    queryClient.fetchQuery(accountsQuery),
    queryClient.fetchQuery(suggestionsQuery('expense')),
    queryClient.fetchQuery(suggestionsQuery('income')),
  ])
  return addListsOf(categories, accounts, {
    expense: expense.categoryIds,
    income: income.categoryIds,
  })
}

/** Every operation of `month`, the latest first. */
async function readMonth(month: string): Promise<TransactionDto[]> {
  const items: TransactionDto[] = []
  for (let page = 1; ; page += 1) {
    const { items: found, total } = await dataOf(
      transactionsControllerList<true>({
        query: { month, sort: 'date_desc', page, limit: PAGE },
      }),
    )
    items.push(...found)
    if (found.length === 0 || items.length >= total) return items
  }
}

/** The budgets the dashboard shows: those chosen there, else those tracked. */
async function readTracked() {
  const layout = await queryClient.fetchQuery(layoutQuery).catch(() => null)
  const chosen =
    layout?.widgets.find(({ type }) => type === 'tracked_budgets')
      ?.categoryIds ?? null
  const { items } = await queryClient.fetchQuery(budgetsQuery(chosen !== null))
  return chosen === null ? items : pickLines(items, chosen)
}

/** Reads what is kept from the API, as it is now. */
async function readFigures(): Promise<NonNullable<KeptLists['figures']>> {
  const month = currentMonth()
  const [overview, budgets, operations] = await Promise.all([
    queryClient.fetchQuery(overviewQuery),
    readTracked(),
    readMonth(month),
  ])
  return {
    at: Date.now(),
    month,
    accounts: checkingOf(overview.accounts),
    budgets: budgets.map(budgetOf),
    operations: operations.map(operationOf),
  }
}

/**
 * Keeps on the phone the names adding needs and the figures Capi shows
 * without a network (#1353): when it opens, after a change, and on the
 * return to the front once they are 5 minutes old.
 */
export function useKeptLists(userId: string) {
  useEffect(() => {
    let stopped = false
    const left = () => stopped
    let keptAt = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    async function keep() {
      if (left() || AppState.currentState !== 'active') return
      const names = await readNames()
      const before = (await readKept(userId))?.figures
      // Signed out meanwhile: nothing may come back on the phone.
      if (left()) return
      await saveKept(userId, { ...names, figures: before })
      const figures = await readFigures()
      if (left()) return
      await saveKept(userId, { ...names, figures })
      keptAt = Date.now()
    }
    // No network, or a locked phone: what was kept before stays.
    const run = () => void keep().catch(() => undefined)
    const runIn = (delay: number) => {
      clearTimeout(timer)
      timer = setTimeout(run, delay)
    }

    runIn(FIRST_MS)
    const stopWatching = onMoved(() => runIn(SETTLED_MS))
    const state = AppState.addEventListener('change', (now) => {
      if (now === 'active' && Date.now() - keptAt > FIGURES_FRESH_MS) run()
    })
    return () => {
      stopped = true
      clearTimeout(timer)
      stopWatching()
      state.remove()
    }
  }, [userId])
}
