import { onlineManager, QueryClient } from '@tanstack/react-query'

/**
 * The offline page's cache: every query of the API stays paused, so adding
 * falls back on the names kept on the phone (`useSavedLists`).
 */
export function offlineQueryClient(): QueryClient {
  onlineManager.setEventListener(() => () => undefined)
  onlineManager.setOnline(false)
  return new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, gcTime: Infinity } },
  })
}
