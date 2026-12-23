import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  documentErrorMessage,
  documentKeys,
  fileDocument,
} from '#/components/documents'
import { afterOwedChanged, owedErrorMessage } from '#/components/owed'
import { manualExpenseErrorMessage } from '#/components/transactions'
import { ApiRequestError } from '#/lib/queries'
import { EntryGoneError } from '#/lib/offline/queue'
import type { PendingEntry } from '#/lib/offline/queue'
import { announceAdded } from './manual-create'
import type { ManualAdd } from './manual-create'
import {
  addOrKeep,
  announceKept,
  correctPending,
  KEPT,
  NeedsConnectionError,
} from './manual-offline'
import { afterManualExpenseChanged } from './queries'

/**
 * Files `receipt.file` in the vault as the receipt of `transactionId`
 * (#889), named after its operation; false when refused (a toast says so).
 */
export async function fileReceiptOf(
  queryClient: QueryClient,
  receipt: { file: File; title: string; transactionsKey: QueryKey },
  transactionId: string,
): Promise<boolean> {
  try {
    await fileDocument({
      file: receipt.file,
      kind: 'receipt',
      title: receipt.title.slice(0, 120),
      transactionId,
    })
  } catch (error) {
    toast.error(documentErrorMessage(error), {
      description: 'Justificatif non rangé.',
    })
    return false
  }
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: receipt.transactionsKey }),
    queryClient.invalidateQueries({ queryKey: documentKeys.vault }),
  ])
  return true
}

/**
 * « Ajouter »: adds `adding`, then `afterAdd` (its receipt), closes and
 * says what was added. Over the meal-voucher card's daily cap (another
 * payment of the day entered elsewhere), `onCapped` refreshes the day so
 * its total shows the error in place. Without a connection it is kept on the
 * phone (#1294); `pending` is one of those, corrected.
 */
export function useCreateManual({
  adding,
  names,
  owed,
  pending,
  hasReceipt,
  afterAdd,
  onClose,
  onCapped,
}: {
  adding: ManualAdd
  names: { from?: string; to?: string; sharedNames: string }
  /** Someone else paid, or it is shared: money owed changes too. */
  owed: boolean
  /** An entry still on the phone, being corrected. */
  pending?: PendingEntry
  hasReceipt: boolean
  afterAdd: (transactionId: string) => Promise<void>
  onClose: () => void
  onCapped: () => void
}) {
  const queryClient = useQueryClient()
  return useMutation({
    // Offline too: the phone keeps the entry.
    networkMode: 'always',
    mutationFn: () =>
      pending
        ? correctPending(pending, adding, hasReceipt)
        : addOrKeep(adding, hasReceipt),
    onSuccess: async (added) => {
      if (added === KEPT) {
        onClose()
        announceKept()
        return
      }
      if (added.saved) await afterAdd(added.saved.id)
      onClose()
      announceAdded(queryClient, { add: adding, added }, names)
      await afterManualExpenseChanged(queryClient)
      if (owed) await afterOwedChanged(queryClient)
    },
    onError: (error) => {
      if (
        error instanceof ApiRequestError &&
        error.apiMessage?.includes('capped at 25')
      ) {
        onCapped()
        return
      }
      if (error instanceof NeedsConnectionError) {
        toast.error(error.message)
        return
      }
      if (error instanceof EntryGoneError) {
        toast.error('Déjà envoyée : corrigez-la dans Opérations.')
        onClose()
        return
      }
      toast.error(
        owed ? owedErrorMessage(error) : manualExpenseErrorMessage(error),
      )
    },
  })
}
