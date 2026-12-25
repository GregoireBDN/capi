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

/**
 * « Ajouter des cryptos », a half panel: a platform, a wallet or a manual
 * account; with `accountId`, that manual account linked to one instead.
 */
export function openAddCrypto(accountId?: string) {
  haptic.open()
  router.push({
    pathname: '/crypto-ajout',
    params: accountId ? { account: accountId } : {},
  })
}

/** A wallet's public keys, a half panel. */
export function openKeys(accountId: string) {
  haptic.open()
  router.push({ pathname: '/cles', params: { account: accountId } })
}

/** The tokens a wallet reads, a half panel. */
export function openTokens(accountId: string) {
  haptic.open()
  router.push({ pathname: '/jetons', params: { account: accountId } })
}
