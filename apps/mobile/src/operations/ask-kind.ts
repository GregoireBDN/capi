import { router } from 'expo-router'
import type { TransactionKind } from '@capi/shared/transaction-labels'
import { haptic } from '#/lib/haptics'

export interface KindAsked {
  /** What gets the type, said under the title: « 3 opérations ». */
  name: string
  /** They all came in: « Remboursement » in place of « Dépense » (#1834). */
  moneyIn: boolean
  onPick: (kind: TransactionKind) => void
}

let asked: KindAsked | null = null

/** Opens « Type » as a half panel; `onPick` gets the kind. */
export function askKind(request: KindAsked) {
  asked = request
  haptic.open()
  router.push('/type')
}

export const kindAsked = () => asked
