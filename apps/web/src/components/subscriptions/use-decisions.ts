import { formatDayMonth } from '@capi/shared/recurring'
import { confirmedMessage } from '@capi/shared/recurring-page'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { RecurringItemDto } from '#/api/types.gen'
import { toast } from '#/lib/toast'
import {
  afterRecurringChanged,
  recurringErrorMessage,
  UNDO_TOAST_MS,
  updateRecurringItem,
} from './queries'

/**
 * What Abonnements and « À faire » (#1868) decide in one tap: a series found
 * by the detector, a prepaid one about to renew.
 */

/** A series found: followed from now on, or never proposed again. */
export function useSuggestionReview() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      item,
      status,
    }: {
      item: RecurringItemDto
      status: 'confirmed' | 'dismissed'
    }) => updateRecurringItem(item.id, { status }),
    onSuccess: async (item) => {
      toast.success(
        item.status === 'confirmed'
          ? confirmedMessage(item)
          : `Ignoré · ${item.name}`,
      )
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
}

/** « Garder »: silent until the next renewal; its toast undoes it. */
export function useKeepRenewal(today: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (item: RecurringItemDto) =>
      updateRecurringItem(item.id, { keepRenewal: true }),
    onSuccess: async (saved) => {
      await afterRecurringChanged(queryClient)
      let undone = false
      toast.success(
        `Renouvelé le ${formatDayMonth(saved.renewalDate!, today)} · ${saved.name}`,
        {
          duration: UNDO_TOAST_MS,
          action: {
            label: 'Annuler',
            onClick: () => {
              if (undone) return
              undone = true
              void updateRecurringItem(saved.id, { keepRenewal: false })
                .then(() => afterRecurringChanged(queryClient))
                .catch(() => toast.error('Impossible d’annuler'))
            },
          },
        },
      )
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })
}
