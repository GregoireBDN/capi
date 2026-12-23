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
  modulesControllerList,
  owedControllerSummary,
  profileControllerUpdate,
  todosControllerTodos,
  transactionsControllerCreateManual,
  transactionsControllerManualSuggestions,
  transactionsControllerRemoveManual,
  transactionsControllerReviewCount,
} from '#/api'
import type { CreateManualTransactionDto, UserDto } from '#/api/types.gen'
import { applyTheme } from './device'
import type { ThemeChoice } from './device'
import type { IsOn } from './pages'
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

/** Read again each time the app or the Menu comes back: a switch shows at once. */
export const modulesQuery = queryOptions({
  queryKey: ['modules'],
  queryFn: () => dataOf(modulesControllerList<true>()),
  staleTime: 0,
})
/** Which modules are on; one not known yet counts as on. */
export function useModules(): IsOn {
  const { data } = useQuery(modulesQuery)
  return (id) =>
    data?.modules.find((module) => module.id === id)?.enabled ?? true
}

export const todosQuery = queryOptions({
  queryKey: ['todos'],
  queryFn: () => dataOf(todosControllerTodos<true>()),
})
export const reviewCountQuery = queryOptions({
  queryKey: ['review-count'],
  queryFn: () => dataOf(transactionsControllerReviewCount<true>()),
})
export const owedQuery = queryOptions({
  queryKey: ['owed'],
  queryFn: () => dataOf(owedControllerSummary<true>()),
})

/** Drawn at once, then kept on the account, as on the web. */
export async function chooseTheme(theme: ThemeChoice) {
  applyTheme(theme)
  const user = await dataOf(profileControllerUpdate<true>({ body: { theme } }))
  queryClient.setQueryData<UserDto | null>(
    ME,
    (me) => me && { ...me, theme: user.theme },
  )
}

const MOVED = [
  'dashboard',
  'budgets',
  'accounts',
  'suggestions',
  'modules',
  'todos',
  'review-count',
  'owed',
]

/** Everything a transaction moves, and what waits, read again. */
export const refreshAll = () =>
  Promise.all(
    MOVED.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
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
