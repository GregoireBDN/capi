import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '#/lib/toast'
import type { EnvelopeDetailDto } from '#/api/types.gen'
import { estimateBody, lineColorIndex } from '@capi/shared/estimate'
import type { EstimateDraft } from '@capi/shared/estimate'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  envelopeKeys,
  setEnvelopeEstimate,
} from './queries'

/** A line's colour, in its order (#940). */
export const LINE_COLORS = [
  'var(--chart-1)',
  'var(--chart-7)',
  'var(--chart-4)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-6)',
  'var(--chart-5)',
  'var(--chart-other)',
]
export const lineColor = (index: number) => LINE_COLORS[lineColorIndex(index)]

/** Saves an envelope's whole estimate, showing it at once. */
export function useSaveEstimate(envelope: EnvelopeDetailDto) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (draft: EstimateDraft) =>
      setEnvelopeEstimate(envelope.id, estimateBody(draft)),
    onSuccess: async (detail) => {
      queryClient.setQueryData(envelopeKeys.detail(envelope.id), detail)
      await afterEnvelopesChanged(queryClient)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
}
