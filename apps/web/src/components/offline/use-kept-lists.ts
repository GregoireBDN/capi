import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { manualSuggestionsQuery } from '#/components/categories'
import { MINUTE_MS, SECOND_MS } from '#/lib/durations'
import { addListsOf, saveAddLists } from '#/lib/offline/lists'
import { accountsQuery, categoriesQuery } from '#/lib/queries'

/** After the page's own requests. */
const FIRST_MS = SECOND_MS
const EVERY_MS = 60 * MINUTE_MS

async function readLists(queryClient: QueryClient) {
  const [categories, accounts, expense, income] = await Promise.all([
    queryClient.fetchQuery(categoriesQuery),
    queryClient.fetchQuery({ ...accountsQuery, staleTime: MINUTE_MS }),
    queryClient.fetchQuery(manualSuggestionsQuery('expense')),
    queryClient.fetchQuery(manualSuggestionsQuery('income')),
  ])
  return addListsOf(categories, accounts, {
    expense: expense.categoryIds,
    income: income.categoryIds,
  })
}

/**
 * Keeps the names adding needs on the phone, so every page can add without a
 * connection: at launch, then on the return to the front, once an hour.
 */
export function useKeptLists(userId: string) {
  const queryClient = useQueryClient()
  useEffect(() => {
    let stopped = false
    const left = () => stopped
    let keptAt = 0

    async function keep() {
      const due = Date.now() - keptAt > EVERY_MS
      if (left() || !due || document.visibilityState === 'hidden') return
      const lists = await readLists(queryClient)
      // Signed out meanwhile: nothing may come back on the phone.
      if (left()) return
      await saveAddLists(userId, lists)
      keptAt = Date.now()
    }
    // Offline, or no store in this browser: the lists kept before stay.
    const run = () => void keep().catch(() => undefined)

    const timer = setTimeout(run, FIRST_MS)
    document.addEventListener('visibilitychange', run)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', run)
    }
  }, [userId, queryClient])
}
