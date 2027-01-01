import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import {
  adminAnnouncementsControllerCreate,
  adminAnnouncementsControllerImage,
  adminAnnouncementsControllerRead,
  adminAnnouncementsControllerRemove,
  adminAnnouncementsControllerStop,
  adminAnnouncementsControllerSwitchCaptureInvite,
} from '#/api'
import type {
  AdminAnnouncementDto,
  CreateAnnouncementDto,
} from '#/api/types.gen'
import { adminUsersKeys } from '#/components/admin-users'
import { unwrap } from '#/lib/queries'

/** The messages (#1850), and whom one can be for. */
const messagesQuery = queryOptions({
  queryKey: [...adminUsersKeys.admin, 'announcements'] as const,
  queryFn: () =>
    unwrap(adminAnnouncementsControllerRead({ throwOnError: false })),
})

export const useMessages = () => useQuery(messagesQuery)

/** The picture of one, read once it is opened: it never changes. */
export const useMessageImage = (message: AdminAnnouncementDto | null) =>
  useQuery({
    queryKey: [...messagesQuery.queryKey, message?.id, 'image'],
    queryFn: () =>
      unwrap(
        adminAnnouncementsControllerImage({
          path: { id: message?.id ?? '' },
          throwOnError: false,
        }),
      ),
    enabled: message?.hasImage === true,
    staleTime: Infinity,
  }).data ?? null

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
/** « Saisie automatique » (#1866), which comes by itself. */
export const useSwitchCaptureInvite = () =>
  useThenRead((on: boolean) =>
    unwrap(
      adminAnnouncementsControllerSwitchCaptureInvite({
        body: { on },
        throwOnError: false,
      }),
    ),
  )
