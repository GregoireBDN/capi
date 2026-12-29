import { addedText, refusedWords } from '@capi/shared/offline-leftovers'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { eraseLeftovers, flushLeftovers } from '#/lib/offline-leftovers'

/**
 * Once, at the opening (#1624): what an older Capi still holds in this
 * browser is sent, then erased. What the API refuses is named, and stays
 * until the user has read it. Renders nothing.
 */
export function OfflineLeftovers({ userId }: { userId: string }) {
  const queryClient = useQueryClient()
  useEffect(() => {
    flushLeftovers(userId)
      .then((report) => {
        if (!report) return
        const { added, refused } = report
        if (added > 0) {
          toast.success(addedText(added))
          void queryClient.invalidateQueries()
        }
        if (refused.length === 0) return
        const { title, about, action } = refusedWords(refused)
        const ids = refused.map(({ id }) => id)
        toast.error(title, {
          id: 'offline-refused',
          description: about,
          descriptionClassName: 'whitespace-pre-line',
          duration: Infinity,
          action: {
            label: action,
            onClick: () => void eraseLeftovers(ids).catch(() => undefined),
          },
        })
      })
      // The browser's storage could not be read: again at the next opening.
      .catch(() => undefined)
  }, [userId, queryClient])
  return null
}
