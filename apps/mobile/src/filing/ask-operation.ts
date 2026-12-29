import type { PrintedReceipt } from '@capi/shared/receipt-operation'
import { router } from 'expo-router'
import type { TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'

interface Asked {
  /** What the document prints: the operations of the same amount first. */
  receipt?: PrintedReceipt
  onPick: (operation: TransactionDto) => void
}

let asked: Asked | null = null

/** « Quelle opération ? », a half panel; `onPick` gets the choice. */
export function askOperation(request: Asked) {
  asked = request
  haptic.open()
  router.push('/justificatif')
}

export const operationAsked = () => asked
