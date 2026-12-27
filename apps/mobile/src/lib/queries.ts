import { jar } from './api-client'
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
  dashboardLayoutControllerReplace,
  dashboardLayoutControllerReset,
  envelopesControllerList,
  investmentsControllerSummary,
  modulesControllerList,
  oidcControllerProviders,
  owedControllerSummary,
  profileControllerUpdate,
  recurringControllerList,
  sharedBudgetsControllerList,
  sharedBudgetsControllerMonth,
  todosControllerTodos,
  transactionsControllerCreateManual,
  transactionsControllerRemoveManual,
  transactionsControllerReviewCount,
  userKeysControllerStatus,
  userKeysControllerUnlock,
} from '#/api'
import { WORTH_MONTHS } from '@capi/shared/dashboard'
import type {
  CreateManualTransactionDto,
  DashboardWidgetDto,
  UserDto,
} from '#/api/types.gen'
import { applyTheme, forgetDevice, keptOfflineUser } from './device'
import type { ThemeChoice } from './device'
import type { IsOn } from './pages'
import { isOffline } from './offline/mode'
import { forgetKept, wipeOffline } from './offline/phone'
import { ApiError, isSignedOut, mayPassLater, sendAgain } from './session-fetch'
import { leavePush } from './push'

const ME = ['me'] as const
const RETRIES = 2
const STALE_MS = 30_000

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error) => {
      if (isSignedOut(error)) leave()
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: STALE_MS,
      retry: (count, error) => count < RETRIES && !isSignedOut(error),
    },
  },
})

/**
 * Nobody is signed in any more: nothing read under the session stays, on
 * the screen or kept to open without a network. What waits to be sent stays
 * until its user signs out, or comes back.
 */
function leave() {
  jar?.clear()
  forgetKept()
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== 'me',
  })
  queryClient.setQueryData(ME, null)
}

/** What a call answers: the client throws an `ApiError` on anything else. */
export async function dataOf<T>(call: Promise<{ data: T }>): Promise<T> {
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
    // Open without a network, Capi asks by itself (`use-server-back.ts`).
    refetchOnWindowFocus: () => !isOffline(),
    // With figures kept, no answer opens Capi without a network at once.
    // And without them, no answer at all shows why at once, with « Réessayer »:
    // only a server that answers it is restarting is asked again.
    retry: (count, error) =>
      count < RETRIES &&
      !isSignedOut(error) &&
      !isSilent(error) &&
      !opensOffline(error),
  })

/** No answer at all: the phone's network, or a server out of reach. */
const isSilent = (error: unknown) =>
  error instanceof ApiError && error.status === 0

/** No answer, and this phone keeps what Capi shows without one (#1353). */
export const opensOffline = (error: unknown): boolean =>
  mayPassLater(error) && keptOfflineUser() !== null

/**
 * The server answered again: Capi opens on `user`, and nothing shown
 * without a network stays behind.
 */
export function enter(user: UserDto | null) {
  if (!user) return leave()
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== 'me',
  })
  queryClient.setQueryData(ME, user)
}

export const signedIn = () => queryClient.refetchQueries({ queryKey: ME })

/** The other ways in this server knows: Google, in production only. */
export const providersQuery = queryOptions({
  queryKey: ['providers'],
  queryFn: () => dataOf(oidcControllerProviders<true>()),
})

export async function signOut() {
  // While the session still stands: this phone stops being notified.
  await leavePush()
  await authControllerLogout<true>().catch(() => undefined)
  leave()
  await wipeOffline()
  forgetDevice()
}

/** Whether this session holds the data key (#745): without it, « Verrouillé ». */
export const dataKeyQuery = queryOptions({
  queryKey: ['data-key'],
  queryFn: () => dataOf(userKeysControllerStatus<true>()),
})
/** The account has a key and this session could not open it. */
export function useDataLocked(): boolean {
  const { data } = useQuery(dataKeyQuery)
  return data !== undefined && data.hasKey && !data.unlocked
}

/** Opens the data with the password, then reads everything again in clear. */
export async function openData(password: string) {
  const status = await dataOf(
    userKeysControllerUnlock<true>({ body: { password } }),
  )
  queryClient.setQueryData(dataKeyQuery.queryKey, status)
  await queryClient.invalidateQueries()
}

export const layoutQuery = queryOptions({
  queryKey: ['dashboard', 'layout'],
  queryFn: () => dataOf(dashboardLayoutControllerGet<true>()),
})
/** The whole layout saved at once; without `widgets`, today's dashboard back. */
export async function saveLayout(widgets: DashboardWidgetDto[] | null) {
  const layout = await dataOf(
    widgets
      ? dashboardLayoutControllerReplace<true>({ body: { widgets } })
      : dashboardLayoutControllerReset<true>(),
  )
  queryClient.setQueryData(layoutQuery.queryKey, layout)
}
export const overviewQuery = queryOptions({
  queryKey: ['dashboard', 'overview'],
  queryFn: () => dataOf(dashboardControllerOverview<true>()),
})
export const historyQuery = queryOptions({
  queryKey: ['dashboard', 'history'],
  queryFn: () =>
    dataOf(
      dashboardControllerHistory<true>({ query: { months: WORTH_MONTHS } }),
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
/** The shared budgets (#562), then one's month. */
export const sharedBudgetsQuery = queryOptions({
  queryKey: ['budgets', 'shared'],
  queryFn: () => dataOf(sharedBudgetsControllerList<true>()),
})
export const sharedMonthQuery = (budget: string, month: string) =>
  queryOptions({
    queryKey: ['budgets', 'shared', budget, month],
    queryFn: () =>
      dataOf(sharedBudgetsControllerMonth<true>({ query: { budget, month } })),
  })
export const envelopesQuery = queryOptions({
  queryKey: ['envelopes'],
  queryFn: () => dataOf(envelopesControllerList<true>()),
})
export const investmentsQuery = queryOptions({
  queryKey: ['investments'],
  queryFn: () => dataOf(investmentsControllerSummary<true>()),
})
export const recurringQuery = queryOptions({
  queryKey: ['recurring'],
  queryFn: () => dataOf(recurringControllerList<true>()),
})
export const categoriesQuery = queryOptions({
  queryKey: ['categories'],
  queryFn: () => dataOf(categoriesControllerList<true>()),
})
export const accountsQuery = queryOptions({
  queryKey: ['accounts'],
  queryFn: () => dataOf(accountsControllerList<true>()),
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
  'fuel',
  'payslips',
  'envelopes',
  'investments',
  'recurring',
  'data-key',
  'transactions',
  'coverage',
  'contacts',
  'crypto',
]

const moved = new Set<() => void>()

/** Calls `listener` each time something was changed and read again. */
export function onMoved(listener: () => void): () => void {
  moved.add(listener)
  return () => moved.delete(listener)
}

/** Everything a transaction moves, and what waits, read again. */
export function refreshAll() {
  moved.forEach((run) => run())
  return Promise.all(
    MOVED.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  )
}

/** `key` is required: without it, sending again could write twice. */
export async function addExpense(
  body: CreateManualTransactionDto & { key: string },
  /** `[]`: sent once, for an entry the phone keeps when no answer comes. */
  waits?: readonly number[],
) {
  const saved = await sendAgain(
    () => dataOf(transactionsControllerCreateManual<true>({ body })),
    waits,
  )
  void refreshAll()
  return saved
}

export async function removeExpense(id: string) {
  await transactionsControllerRemoveManual<true>({ path: { id } })
  await refreshAll()
}
