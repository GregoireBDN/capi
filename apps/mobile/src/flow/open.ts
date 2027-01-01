import { router } from 'expo-router'
import type { FlowBlockKey } from '@capi/shared/money-flow'
import { haptic } from '#/lib/haptics'

/** A block of the flow in full, on its own page. */
export function openBlock(block: FlowBlockKey, month: string) {
  haptic.open()
  router.push(`/money-flow/${block}?month=${month}`)
}

/** « Voir l’image »: the whole flow, full screen. */
export function openPicture(month: string) {
  haptic.open()
  router.push(`/schema?month=${month}`)
}
