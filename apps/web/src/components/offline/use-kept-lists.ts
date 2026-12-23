import { useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { manualSuggestionsQuery } from '#/components/categories'
import { MINUTE_MS, SECOND_MS } from '@capi/shared/durations'
import { addListsOf, saveAddLists, savedAddLists } from '#/lib/offline/lists'
import type { AddLists } from '#/lib/offline/lists'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { readFigures } from './kept-figures'

/** After the page's own requests, or a change's. */
const SETTLED_MS = 2 * SECOND_MS
const NAMES_FIRST_MS = SECOND_MS
const EVERY_MS = 5 * MINUTE_MS

async function readNames(queryClient: QueryClient): Promise<AddLists> {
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

async function savedFigures(userId: string) {
  const saved = await savedAddLists()
  return saved?.userId === userId ? saved.value.figures : undefined
}

/**
 * Keeps on the phone the names adding needs (#1294) and the figures Capi
 * shows opened without a connection (#1295): at launch, after a change, and
 * on the return to the front when they are 5 minutes old.
 */
export function useKeptLists(userId: string) {
  const queryClient = useQueryClient()
  useEffect(() => {
    let stopped = false
    const left = () => stopped
    let keptAt = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    async function keep() {
      if (left() || document.visibilityState === 'hidden') return
      const names = await readNames(queryClient)
      const before = await savedFigures(userId)
      // Signed out meanwhile: nothing may come back on the phone.
      if (left()) return
      await saveAddLists(userId, { ...names, figures: before })
      const figures = await readFigures(queryClient)
      if (left()) return
      await saveAddLists(userId, { ...names, figures })
      keptAt = Date.now()
    }
    // Offline, or no store in this browser: what was kept before stays.
    const run = () => void keep().catch(() => undefined)
    const runIn = (delay: number) => {
      clearTimeout(timer)
      timer = setTimeout(run, delay)
    }
    const onFront = () => {
      if (Date.now() - keptAt > EVERY_MS) run()
    }

    runIn(NAMES_FIRST_MS)
    document.addEventListener('visibilitychange', onFront)
    const stopWatching = queryClient.getMutationCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'success') {
        runIn(SETTLED_MS)
      }
    })
    return () => {
      stopped = true
      clearTimeout(timer)
      stopWatching()
      document.removeEventListener('visibilitychange', onFront)
    }
  }, [userId, queryClient])
}
