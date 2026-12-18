/**
 * The big figure of Réglages › Sécurité (« 4 sur 5 », the owner's
 * « C · Grand chiffre », #1097): how many of its safeguards are in place.
 * The password, the second step (the email code at least) and the devices
 * list are always there; the data key adds two that can be missing: the
 * data open on this device and the recovery key kept.
 */
export function securityScore(dataKey: {
  hasKey: boolean
  unlocked: boolean
  recoveryKey: string
}): { done: number; total: number } {
  const always = 3
  if (!dataKey.hasKey) return { done: always, total: always }
  return {
    done:
      always +
      (dataKey.unlocked ? 1 : 0) +
      (dataKey.recoveryKey === 'confirmed' ? 1 : 0),
    total: always + 2,
  }
}
