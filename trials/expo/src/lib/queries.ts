import {
  QueryCache,
  QueryClient,
  queryOptions,
  useQuery,
} from '@tanstack/react-query'
import { api, ApiError } from './api'
import type {
  Account,
  Budgets,
  Category,
  History,
  NewExpense,
  Overview,
  Suggestions,
  Transaction,
  Widget,
} from './types'

const ME = ['me'] as const

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (error instanceof ApiError && error.status === 401)
        queryClient.setQueryData(ME, null)
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) =>
        count < 2 && !(error instanceof ApiError && error.status === 401),
    },
  },
})

/** The signed-in user; null once the API says there is none. */
export const useMe = () =>
  useQuery({
    queryKey: ME,
    queryFn: () =>
      api<{ id: string }>('/auth/me').catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 401) return null
        throw error
      }),
    staleTime: Infinity,
  })

export const signedIn = () => queryClient.refetchQueries({ queryKey: ME })

export async function signOut() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined)
  queryClient.clear()
  queryClient.setQueryData(ME, null)
}

const get = <T>(key: string, path: string) =>
  queryOptions({ queryKey: [key, path], queryFn: () => api<T>(path) })

export const layoutQuery = get<{ widgets: Widget[] }>(
  'dashboard',
  '/dashboard/layout',
)
export const overviewQuery = get<Overview>('dashboard', '/dashboard/overview')
export const historyQuery = get<History>(
  'dashboard',
  '/dashboard/history?months=13',
)
export const budgetsQuery = (all: boolean) =>
  get<Budgets>('budgets', `/budgets/envelopes${all ? '?all=true' : ''}`)
export const categoriesQuery = get<Category[]>('categories', '/categories')
export const accountsQuery = get<Account[]>('accounts', '/accounts')
export const suggestionsQuery = get<Suggestions>(
  'suggestions',
  '/transactions/manual/suggestions?kind=expense',
)

const changed = () =>
  Promise.all(
    ['dashboard', 'budgets', 'accounts', 'suggestions'].map((key) =>
      queryClient.invalidateQueries({ queryKey: [key] }),
    ),
  )

export async function addExpense(body: NewExpense): Promise<Transaction> {
  const saved = await api<Transaction>('/transactions/manual', {
    method: 'POST',
    body,
  })
  void changed()
  return saved
}

export async function removeExpense(id: string) {
  await api(`/transactions/manual/${id}`, { method: 'DELETE' })
  await changed()
}

export const refreshAll = () => changed()
