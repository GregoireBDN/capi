import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  adminAnnouncementsControllerCreate,
  adminAnnouncementsControllerRead,
  adminAnnouncementsControllerRemove,
  adminAnnouncementsControllerStop,
} from '#/api'
import type { CreateAnnouncementDto } from '#/api/types.gen'
import { adminUsersKeys } from '#/components/admin-users'
import { unwrap } from '#/lib/queries'

/** The messages (#1850), and whom one can be for. */
const messagesQuery = queryOptions({
  queryKey: [...adminUsersKeys.admin, 'announcements'] as const,
  queryFn: () =>
    unwrap(adminAnnouncementsControllerRead({ throwOnError: false })),
})

export const useMessages = () => useQuery(messagesQuery)

/** What is done to one, then the list read again. */
function useThenRead<T>(act: (what: T) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: act,
    onSettled: () =>
      client.invalidateQueries({ queryKey: messagesQuery.queryKey }),
  })
}

export const useSendMessage = () =>
  useThenRead((body: CreateAnnouncementDto) =>
    unwrap(adminAnnouncementsControllerCreate({ body, throwOnError: false })),
  )
export const useStopMessage = () =>
  useThenRead((id: string) =>
    unwrap(
      adminAnnouncementsControllerStop({ path: { id }, throwOnError: false }),
    ),
  )
export const useRemoveMessage = () =>
  useThenRead((id: string) =>
    unwrap(
      adminAnnouncementsControllerRemove({ path: { id }, throwOnError: false }),
    ),
  )
