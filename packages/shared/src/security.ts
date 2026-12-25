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

/** What the top of Réglages › Sécurité says: all fine, or the one thing to do. */
export function securityState(dataKey: {
  hasKey: boolean
  unlocked: boolean
  recoveryKey: string
}): 'ok' | 'locked' | 'key' {
  if (!dataKey.hasKey) return 'ok'
  if (!dataKey.unlocked) return 'locked'
  return dataKey.recoveryKey === 'confirmed' ? 'ok' : 'key'
}

export const SECURITY_WORDS = {
  ok: 'Tout est en ordre',
  locked: 'Données fermées ici',
  key: 'Clé de secours à ranger',
} as const

/** Same reading as the API: case, spaces and dashes ignored, O as 0, I/L as 1. */
export function sameRecoveryKey(a: string, b: string): boolean {
  const clean = (value: string) =>
    value
      .toUpperCase()
      .replace(/[\s-]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1')
  return clean(a) === clean(b)
}

/** `JBSWY3DPEHPK3PXP` → `JBSW Y3DP EHPK 3PXP`: easier to type by hand. */
export const groupSecret = (secret: string) =>
  secret.replace(/(.{4})/g, '$1 ').trim()

/** How many ways through the second step: the email, the app, Face ID. */
export const secondStepWays = (totp: boolean, passkeys: number): number =>
  1 + (totp ? 1 : 0) + (passkeys > 0 ? 1 : 0)

/** A session's device as it is named in the list. */
export const deviceName = (session: { device: string | null }): string =>
  session.device ?? 'Appareil inconnu'

/** A phone, a tablet or a computer, from the coarse device name. */
export function deviceKind(
  device: string | null,
): 'phone' | 'tablet' | 'computer' {
  if (device && /iPhone|Android/.test(device)) return 'phone'
  if (device?.includes('iPad')) return 'tablet'
  return 'computer'
}

const REUSE_TIME = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Europe/Paris',
})

/** What a session cut by reuse detection says (#292). */
export const reuseWords = (reuseDetectedAt: string): string =>
  `Déconnecté : réutilisation détectée le ${REUSE_TIME.format(new Date(reuseDetectedAt))}`

/**
 * What each way of the second step is, in a few words under its name (the
 * owner, 2026-12-25: the names alone were not clear), on the web and in the
 * app.
 */
export function secondStepHints(status?: {
  totp: boolean
  passkeys: number
  recoveryCodesLeft: number
}) {
  const passkeys = status?.passkeys ?? 0
  const codes = status?.recoveryCodesLeft ?? 0
  const devices = passkeys > 1 ? `Sur ${passkeys} appareils` : 'Sur 1 appareil'
  return {
    email: 'Un code par email',
    totp: status?.totp
      ? 'Les codes viennent de votre app'
      : 'Une app qui donne les codes',
    faceId: passkeys > 0 ? devices : 'Sans mot de passe ni code',
    recovery:
      codes > 0
        ? `${codes} code${codes > 1 ? 's' : ''} de secours`
        : 'Des codes à garder, sans téléphone',
  }
}
