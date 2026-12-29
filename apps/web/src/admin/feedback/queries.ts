import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import type { FeedbackState } from '@capi/shared/feedback'
import {
  adminFeedbackControllerList,
  adminFeedbackControllerPicture,
  adminFeedbackControllerRemove,
  adminFeedbackControllerSetState,
} from '#/api'
import type { FeedbackDto } from '#/api/types.gen'
import { adminUsersKeys } from '#/components/admin-users'
import { unwrap } from '#/lib/queries'
import { toast } from '#/lib/toast'

/** What the testers sent (#1688): under the admin's own key, as its users. */
const KEY = [...adminUsersKeys.admin, 'feedback'] as const

const feedbackQuery = queryOptions({
  queryKey: KEY,
  queryFn: () => unwrap(adminFeedbackControllerList({ throwOnError: false })),
})

export const useFeedback = () => useQuery(feedbackQuery)

/** How many he has not looked at yet: the tab's count. */
export const useNewFeedbackCount = () =>
  useQuery({
    ...feedbackQuery,
    select: (list) => list.filter(({ state }) => state === 'new').length,
  }).data ?? 0

/** Read once: a picture sent never changes. */
export const useFeedbackPicture = ({ id, hasPicture }: FeedbackDto) =>
  useQuery({
    queryKey: [...KEY, id, 'picture'],
    queryFn: () =>
      unwrap(
        adminFeedbackControllerPicture({ path: { id }, throwOnError: false }),
      ),
    enabled: hasPicture,
    staleTime: Infinity,
  }).data?.picture

const MOVED: Record<FeedbackState, string> = {
  new: 'Remis dans Nouveaux',
  todo: 'Mis dans À faire',
  done: 'Réglé',
}

export function useSettleFeedback(onDone: () => void) {
  const client = useQueryClient()
  const done = async (said: string) => {
    await client.invalidateQueries({ queryKey: KEY, exact: true })
    toast.success(said)
    onDone()
  }
  const move = useMutation({
    mutationFn: ({ id, state }: Pick<FeedbackDto, 'id' | 'state'>) =>
      unwrap(
        adminFeedbackControllerSetState({
          path: { id },
          body: { state },
          throwOnError: false,
        }),
      ),
    onSuccess: (_data, { state }) => done(MOVED[state]),
  })
  const remove = useMutation({
    mutationFn: (id: string) =>
      unwrap(
        adminFeedbackControllerRemove({ path: { id }, throwOnError: false }),
      ),
    onSuccess: () => done('Retour supprimé'),
  })
  return { move, remove, busy: move.isPending || remove.isPending }
}
