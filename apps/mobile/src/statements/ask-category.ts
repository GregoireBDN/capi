import { router } from 'expo-router'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { haptic } from '#/lib/haptics'

export interface CategoryAsked {
  /** The operation classed, said under the title. */
  name: string
  kind: TransactionKind
  /** Money in: « Remboursement » in place of « Dépense » (#1834). */
  moneyIn?: boolean
  categoryId: string | null
  onPick: (categoryId: string) => void
}

let asked: CategoryAsked | null = null

/** Opens « Classer dans » as a half panel; `onPick` gets the category. */
export function askCategory(request: CategoryAsked) {
  asked = request
  haptic.open()
  router.push('/classer')
}

export const categoryAsked = () => asked
