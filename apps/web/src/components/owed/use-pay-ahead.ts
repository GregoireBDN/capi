import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ContactDto } from '#/api/types.gen'
import { toast } from '#/lib/toast'
import { afterOwedChanged, owedErrorMessage, updateContact } from './queries'

/**
 * « Régler d’avance » (#1070), turned on and off where it is read: their
 * money in repays what they owe, then pays their charges to come ahead.
 */
export function usePayAhead(contact: ContactDto) {
  const queryClient = useQueryClient()
  const ahead = useMutation({
    mutationFn: (alwaysPayAhead: boolean) =>
      updateContact(contact.id, { alwaysPayAhead }),
    onSuccess: async (_, alwaysPayAhead) => {
      await afterOwedChanged(queryClient)
      toast.success(
        alwaysPayAhead
          ? `Règlement d’avance activé · ${contact.name}`
          : `Règlement d’avance arrêté · ${contact.name}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return {
    checked: ahead.isPending ? ahead.variables : contact.alwaysPayAhead,
    onCheckedChange: (next: boolean) => ahead.mutate(next),
  }
}
