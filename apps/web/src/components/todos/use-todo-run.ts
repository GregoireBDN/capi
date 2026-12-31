import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { currentDay } from '@capi/shared/calendar'
import { goToStep, passStep, runWith } from '@capi/shared/todo-run'
import type { TodoRun } from '@capi/shared/todo-run'
import { DRAFTS_KEY } from '#/lib/drafts'

/** With the drafts: kept from page to page, forgotten at the sign-out. */
const RUN_KEY = [DRAFTS_KEY, 'todo-run'] as const

/** Where today's round of « À faire » is (#1868): done, passed, in front. */
export function useTodoRun(open: readonly string[]) {
  const queryClient = useQueryClient()
  const kept = useQuery<TodoRun | null>({
    queryKey: RUN_KEY,
    queryFn: () => null,
    enabled: false,
    initialData: null,
    gcTime: Infinity,
  }).data
  const run = runWith(kept, currentDay(), open)
  const set = (next: TodoRun) => queryClient.setQueryData(RUN_KEY, next)
  // The tasks seen are remembered: once done, their disc is ticked.
  useEffect(() => {
    if (run !== kept) queryClient.setQueryData(RUN_KEY, run)
  })
  return {
    run,
    goTo: (key: string) => set(goToStep(run, key)),
    pass: (key: string, items?: readonly { id: string }[]) =>
      set(passStep(run, key, items)),
  }
}
