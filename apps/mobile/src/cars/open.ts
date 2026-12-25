import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** A car of the share in its half panel; a new one without `id`. */
export function openCar(share: string, id?: string) {
  haptic.open()
  router.push({ pathname: '/voiture', params: id ? { share, id } : { share } })
}

/** A habitual trip (« Au km ») in its half panel; a new one without `id`. */
export function openTrip(share: string, id?: string) {
  haptic.open()
  router.push({ pathname: '/trajet', params: id ? { share, id } : { share } })
}

/** The categories whose expenses are fills. */
export function openFills(share: string) {
  haptic.open()
  router.push({ pathname: '/pleins', params: { share } })
}
