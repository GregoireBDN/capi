import { router } from 'expo-router'
import { plural } from '@capi/shared/plural'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'
import type { RowActions } from './OperationsList'
import { changeOperation, reviewAgain } from './queries'

/** A save the server refused: the reason in a toast. */
export const refused = (failure: unknown) => {
  haptic.refused()
  toastFailed(saveFailure(failure))
}

/** « Annuler » of a « Valider »: the rows go back to « À revoir ». */
export const announceValidated = (items: readonly TransactionDto[]) =>
  toast({
    text:
      items.length > 1
        ? plural(items.length, 'opération validée', 'opérations validées')
        : 'Opération validée',
    action: {
      label: 'Annuler',
      run: () => {
        haptic.key()
        reviewAgain(items).catch(refused)
      },
    },
  })

const open = (id: string, on?: 'category') => {
  haptic.open()
  router.push({ pathname: '/operation', params: on ? { id, on } : { id } })
}

/** What a row does: it opens, and in « À revoir » it is validated or filed. */
export const rowActions = (categories: readonly CategoryDto[]): RowActions => ({
  onOpen: ({ id }) => open(id),
  onFile: ({ id }) => open(id, 'category'),
  onValidate: (item) => {
    haptic.done()
    changeOperation({
      item,
      changes: { needsReview: false },
      categories,
      leave: true,
    })
      .then(() => announceValidated([item]))
      .catch(refused)
  },
  onReview: (item) => {
    haptic.done()
    changeOperation({
      item,
      changes: { needsReview: true },
      categories,
      leave: false,
    })
      .then(() => toast({ text: 'Opération à revoir' }))
      .catch(refused)
  },
})
