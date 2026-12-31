import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { DRAFTS_KEY } from '#/lib/drafts'
import type { TaskHead } from './task-place'

/** With the run (`use-todo-run`): forgotten at the sign-out. */
const TITLES_KEY = [DRAFTS_KEY, 'todo-titles'] as const

type Titles = Readonly<Record<string, string>>

/** What each task seen was called: one done has left the API's list. */
export function useSeenTitles(tasks: readonly TaskHead[]): Titles {
  const queryClient = useQueryClient()
  const kept = useQuery<Titles>({
    queryKey: TITLES_KEY,
    queryFn: () => ({}),
    enabled: false,
    initialData: {},
    gcTime: Infinity,
  }).data
  const fresh = tasks.some(({ key, title }) => kept[key] !== title)
  const titles = fresh
    ? {
        ...kept,
        ...Object.fromEntries(tasks.map(({ key, title }) => [key, title])),
      }
    : kept
  useEffect(() => {
    if (fresh) queryClient.setQueryData(TITLES_KEY, titles)
  })
  return titles
}
