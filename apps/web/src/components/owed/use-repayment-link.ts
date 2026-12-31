import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  chargesPaid,
  foundCents,
  foundWords,
} from '@capi/shared/repayment-found'
import type { RepaymentSuggestionDto } from '#/api/types.gen'
import { toast } from '#/lib/toast'
import { linkAdvance, unlinkAdvance } from './advances'
import {
  afterOwedChanged,
  linkRepayment,
  owedErrorMessage,
  UNDO_TOAST_MS,
  unlinkPayment,
} from './queries'

/** What a transfer pays: what is owed (#359), or charges to come (#1038). */
async function pay(found: RepaymentSuggestionDto) {
  const { transactionId, links, charges } = found
  const { said } = foundWords(found)
  if (charges.length > 0) {
    const { linkedCents, advances } = await linkAdvance({
      transactionId,
      items: chargesPaid(charges),
    })
    return {
      said: said(linkedCents),
      undo: () => Promise.all(advances.map(({ id }) => unlinkAdvance(id))),
    }
  }
  const { linkedCents, payments } = await linkRepayment({
    transactionId,
    items: links,
  })
  return {
    said: said(linkedCents),
    undo: () => Promise.all(payments.map(({ id }) => unlinkPayment(id))),
  }
}

/**
 * A repayment found among the transfers, marked in one tap and undone from
 * its toast: « À revoir » and « À faire » (#1868). `cents`: what it pays.
 */
export function useRepaymentLink(suggestion: RepaymentSuggestionDto) {
  const queryClient = useQueryClient()
  const link = useMutation({
    mutationFn: () => pay(suggestion),
    onSuccess: async ({ said, undo }) => {
      await afterOwedChanged(queryClient)
      let undone = false
      toast.success(said, {
        duration: UNDO_TOAST_MS,
        action: {
          label: 'Annuler',
          onClick: () => {
            if (undone) return
            undone = true
            void undo()
              .then(() => afterOwedChanged(queryClient))
              .catch((error: unknown) => toast.error(owedErrorMessage(error)))
          },
        },
      })
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return { link, cents: foundCents(suggestion) }
}
