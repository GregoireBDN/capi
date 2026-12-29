import { leavesReview } from '@capi/shared/transaction-changes'
import {
  bulkKeys,
  describeBulkChange,
} from '@capi/shared/transaction-selection'
import type { BulkChange } from '@capi/shared/transaction-selection'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import type { CategoryDto, TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { toast, toastFailed } from '#/ui/Toast'
import { changeOperations, restoreOperations } from './queries'

/** The four keys of the bar of a selection. */
export type BulkKey = 'category' | 'kind' | 'oneOff' | 'review'

/**
 * What a key sends for the ticked operations, or null when it cannot act:
 * « Type » while one has a category (#368), « Revue » while none waits.
 * « Catégorie » and « Type » ask first: their answer is `choice`.
 */
export function keyChange(
  key: BulkKey,
  items: readonly TransactionDto[],
  choice?: { categoryId?: string; kind?: TransactionKind },
): BulkChange | null {
  const can = bulkKeys(items)
  switch (key) {
    case 'category':
      return choice?.categoryId ? { categoryId: choice.categoryId } : null
    case 'kind':
      return can.kind && choice?.kind ? { kind: choice.kind } : null
    case 'oneOff':
      return { isOneOff: !can.allOneOff }
    case 'review':
      return can.review ? { needsReview: false } : null
  }
}

const refused = (failure: unknown) => {
  haptic.refused()
  toastFailed(saveFailure(failure))
}

/**
 * Applies `changes` to every ticked operation, like the web's bulk actions:
 * one request, then a toast whose « Annuler » puts each one back. False when
 * the server refused: nothing changed.
 */
export async function changeSelection(
  items: readonly TransactionDto[],
  changes: BulkChange,
  {
    categories,
    reviewing,
  }: { categories: readonly CategoryDto[]; reviewing: boolean },
): Promise<boolean> {
  if (items.length === 0) return false
  const category = categories.find(({ id }) => id === changes.categoryId)
  try {
    await changeOperations({
      items,
      changes,
      categories,
      leave: reviewing && leavesReview(changes),
    })
  } catch (failure) {
    refused(failure)
    return false
  }
  haptic.done()
  toast({
    text: describeBulkChange(items.length, changes, category),
    action: {
      label: 'Annuler',
      run: () => {
        haptic.key()
        restoreOperations(items).catch(refused)
      },
    },
  })
  return true
}
