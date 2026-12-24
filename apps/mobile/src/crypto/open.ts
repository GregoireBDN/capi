import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/**
 * « À préciser » on a crypto account, a half panel: the answers to one
 * movement, or without one the answers already given.
 */
export function openPending(accountId: string, movementId?: string) {
  haptic.open()
  router.push({
    pathname: '/preciser',
    params: movementId
      ? { account: accountId, id: movementId }
      : { account: accountId },
  })
}

/** A crypto account's movements, a half panel. */
export function openMovements(accountId: string) {
  haptic.open()
  router.push({ pathname: '/mouvements', params: { account: accountId } })
}

/** A line typed by hand, a half panel: a new one, or `holdingId` corrected. */
export function openHolding(accountId: string, holdingId?: string) {
  haptic.open()
  router.push({
    pathname: '/avoir',
    params: holdingId
      ? { account: accountId, id: holdingId }
      : { account: accountId },
  })
}
