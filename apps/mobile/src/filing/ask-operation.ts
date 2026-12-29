import { router } from 'expo-router'
import type { TransactionDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'

type Picked = (operation: TransactionDto) => void

let onPick: Picked | null = null

/** « Quelle opération ? », a half panel; `picked` gets the choice. */
export function askOperation(picked: Picked) {
  onPick = picked
  haptic.open()
  router.push('/justificatif')
}

export const operationAsked = () => onPick
