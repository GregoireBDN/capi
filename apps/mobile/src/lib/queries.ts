import './api-client'
import {
  QueryCache,
  QueryClient,
  queryOptions,
  useQuery,
} from '@tanstack/react-query'
import {
  accountsControllerList,
  authControllerLogout,
  authControllerMe,
  budgetsControllerEnvelopes,
  categoriesControllerList,
  dashboardControllerHistory,
  dashboardControllerOverview,
  dashboardLayoutControllerGet,
  transactionsControllerCreateManual,
  transactionsControllerManualSuggestions,
  transactionsControllerRemoveManual,
} from '#/api'
import type { CreateManualTransactionDto } from '#/api/types.gen'
import { isSignedOut, sendAgain } from './session-fetch'

const ME = ['me'] as const
const RETRIES = 2
const STALE_MS = 30_000
/** A year of month ends and the current one. */
const HISTORY_MONTHS = 13

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (isSignedOut(error)) queryClient.setQueryData(ME, null)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: STALE_MS,
      retry: (count, error) => count < RETRIES && !isSignedOut(error),
    },
  },
})

/** What a call answers: the client throws an `ApiError` on anything else. */
async function dataOf<T>(call: Promise<{ data: T }>): Promise<T> {
  return (await call).data
}

/** The signed-in user; null once the API says there is none. */
export const useMe = () =>
  useQuery({
    queryKey: ME,
    queryFn: () =>
      dataOf(authControllerMe<true>()).catch((error: unknown) => {
        if (isSignedOut(error)) return null
        throw error
      }),
    staleTime: Infinity,
  })

export const signedIn = () => queryClient.refetchQueries({ queryKey: ME })

export async function signOut() {
  await authControllerLogout<true>().catch(() => undefined)
  queryClient.clear()
  queryClient.setQueryData(ME, null)
}

export const layoutQuery = queryOptions({
  queryKey: ['dashboard', 'layout'],
  queryFn: () => dataOf(dashboardLayoutControllerGet<true>()),
})
export const overviewQuery = queryOptions({
  queryKey: ['dashboard', 'overview'],
  queryFn: () => dataOf(dashboardControllerOverview<true>()),
})
export const historyQuery = queryOptions({
  queryKey: ['dashboard', 'history'],
  queryFn: () =>
    dataOf(
      dashboardControllerHistory<true>({ query: { months: HISTORY_MONTHS } }),
    ),
})
export const budgetsQuery = (all: boolean) =>
  queryOptions({
    queryKey: ['budgets', { all }],
    queryFn: () =>
      dataOf(
        budgetsControllerEnvelopes<true>({ query: all ? { all } : undefined }),
      ),
  })
export const categoriesQuery = queryOptions({
  queryKey: ['categories'],
  queryFn: () => dataOf(categoriesControllerList<true>()),
})
export const accountsQuery = queryOptions({
  queryKey: ['accounts'],
  queryFn: () => dataOf(accountsControllerList<true>()),
})
export const suggestionsQuery = queryOptions({
  queryKey: ['suggestions'],
  queryFn: () =>
    dataOf(
      transactionsControllerManualSuggestions<true>({
        query: { kind: 'expense' },
      }),
    ),
})

/** Everything a transaction moves, read again. */
export const refreshAll = () =>
  Promise.all(
    ['dashboard', 'budgets', 'accounts', 'suggestions'].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  )

/** `key` is required: without it, sending again could write twice. */
export async function addExpense(
  body: CreateManualTransactionDto & { key: string },
) {
  const saved = await sendAgain(() =>
    dataOf(transactionsControllerCreateManual<true>({ body })),
  )
  void refreshAll()
  return saved
}

export async function removeExpense(id: string) {
  await transactionsControllerRemoveManual<true>({ path: { id } })
  await refreshAll()
}
