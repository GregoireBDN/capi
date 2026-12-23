import { queryOptions } from '@tanstack/react-query'
import { pendingEntries } from '#/lib/offline/queue'

/** What waits on this phone for `userId`; read without any connection. */
export function pendingQuery(userId: string) {
  return queryOptions({
    queryKey: ['offline', userId] as const,
    queryFn: () => pendingEntries(userId),
    networkMode: 'always',
    staleTime: 0,
  })
}
