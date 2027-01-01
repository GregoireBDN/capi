import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { toast } from '#/lib/toast'
import type { CaptureFiling } from './CaptureSheet'
import {
  confirmCapture,
  deleteCapture,
  fileAlways,
  keepCapture,
  refreshAfterCapture,
} from './queries'

/** Files, keeps or deletes a captured payment: « À confirmer » and « À faire ». */
export function useCaptureFiling(onDone: () => void) {
  const queryClient = useQueryClient()
  const file = useMutation({
    mutationFn: async ({
      line,
      category,
      always,
      accountId,
    }: CaptureFiling) => {
      await confirmCapture(line.id, category.id, accountId)
      // The payment is filed even when the rule cannot be made.
      if (always) await fileAlways(line.merchant, category.id).catch(() => {})
    },
    onSuccess: async (_, { category }) => {
      onDone()
      await refreshAfterCapture(queryClient)
      toast.success(`Classé dans ${category.name}`)
    },
    onError: () => toast.error('Paiement pas classé, réessayez'),
  })
  const remove = useMutation({
    mutationFn: (line: CaptureInboxLineDto) => deleteCapture(line.id),
    onSuccess: async () => {
      onDone()
      await refreshAfterCapture(queryClient)
      toast.success('Paiement supprimé')
    },
    onError: () => toast.error('Paiement pas supprimé, réessayez'),
  })
  const keep = useMutation({
    mutationFn: (line: CaptureInboxLineDto) => keepCapture(line.id),
    onSuccess: async () => {
      await refreshAfterCapture(queryClient)
      toast.success('Paiement gardé')
    },
    onError: () => toast.error('Paiement pas gardé, réessayez'),
  })
  const busy = file.isPending || remove.isPending || keep.isPending
  return { file, remove, keep, busy }
}
