import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** Leads to a page of Capi by its address, the web app's own. */
export function openPage(path: string) {
  haptic.open()
  router.push(path)
}
