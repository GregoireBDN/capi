import { currentDay } from '@capi/shared/calendar'
import { goToStep, passStep, runWith } from '@capi/shared/todo-run'
import type { TodoRun } from '@capi/shared/todo-run'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { queryClient } from '#/lib/queries'

/** Kept from page to page in the app's memory, forgotten at the sign-out. */
const runQuery = queryOptions({
  queryKey: ['todo-run'],
  queryFn: (): TodoRun | null => null,
  enabled: false,
  initialData: null as TodoRun | null,
  gcTime: Infinity,
})

const keep = (run: TodoRun) => queryClient.setQueryData(runQuery.queryKey, run)

/** Where today's round of « À faire » is (#1868): done, passed, in front. */
export function useTodoRun(open: readonly string[]) {
  const kept = useQuery(runQuery).data
  const run = runWith(kept, currentDay(), open)
  // The tasks seen are remembered: once done, their disc is ticked.
  useEffect(() => {
    if (run !== kept) keep(run)
  })
  return {
    run,
    goTo: (key: string) => keep(goToStep(run, key)),
    pass: (key: string, items?: readonly { id: string }[]) =>
      keep(passStep(run, key, items)),
  }
}
