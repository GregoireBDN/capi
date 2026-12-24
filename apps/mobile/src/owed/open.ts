import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** Leads to a page of Capi by its address, the web app's own. */
export function openPage(path: string) {
  haptic.open()
  router.push(path)
}

/** Opens one line of « Les comptes » in its half panel. */
export function openPart(
  params: { contactId: string } & ({ id: string } | { claim: string }),
) {
  haptic.open()
  router.push({ pathname: '/part', params })
}
