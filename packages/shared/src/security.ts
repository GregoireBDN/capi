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
  key: 'Code de secours à garder',
} as const

/**
 * Whether the recovery key is offered by itself now (#745, #1568): the data
 * is open here, the key was never typed back, it was not offered or put off
 * in this visit already, and the welcome is neither on screen nor waiting
 * to come back. So a new account sees it on the first screen after the
 * welcome, never over it.
 */
export function offersRecoveryKey(now: {
  dataKey: { unlocked: boolean; recoveryKey: string } | undefined
  /** Offered or put off since the app or the tab was opened. */
  offered: boolean
  /** The welcome is shown, or was left for a statement and comes back. */
  welcome: boolean
}): boolean {
  if (!now.dataKey?.unlocked || now.dataKey.recoveryKey === 'confirmed') {
    return false
  }
  return !now.offered && !now.welcome
}

/**
 * Whether the welcome ends on its recovery key screen (#1568, the owner,
 * 2026-12-28: the key is part of the welcome, in its design, explained,
 * never in the way): the data is open here and no key was typed back.
 */
export const welcomeOffersRecoveryKey = (
  dataKey: { unlocked: boolean; recoveryKey: string } | undefined,
): boolean => offersRecoveryKey({ dataKey, offered: false, welcome: false })

/**
 * Why a recovery key, for someone who never heard of one (the owner,
 * 2026-12-28: « chiffrés », « la clé les rouvre » are not clear to people
 * who are not into cryptography, and a list of lines with icons « trop
 * bizarrement expliqué »; his choice of three mockups, « Le code
 * flouté »): the thing itself, a code not made yet so drawn blurred
 * (`groups` are a drawing, never a key), and one sentence of everyday
 * words. It is called a code. The words say what is true (his question:
 * « ça a un sens, sachant que tu peux faire mot de passe oublié ? »): the
 * email link gives the account and the amounts back, never the texts the
 * password protects; the code does. No « libellé » either (his word:
 * « un utilisateur lambda » does not know what one is): « le nom de tes
 * dépenses ».
 */
export const RECOVERY_KEY_PREVIEW = {
  label: 'Ton code de secours',
  groups: ['7KQ2', 'M9XD', 'WAZE', 'P4LT', 'VEGA', 'H3NM', '1K9X', 'TXT3'],
  about: 'Avec ce code, tu retrouves tout.',
} as const

/** The words of each screen of the welcome's key: title, note, its keys. */
export const RECOVERY_KEY_WORDS = {
  create: {
    title: 'Et si tu oublies ton mot de passe ?',
    note: 'Par e-mail, tu retrouves tes montants, pas le nom de tes dépenses.',
    action: 'Créer mon code',
    other: 'Plus tard',
  },
  keep: {
    title: 'Voici ton code de secours',
    note: 'Garde-le hors de Capi : sur papier, par exemple.',
    action: 'Je l’ai noté',
    other: 'Garder ailleurs',
  },
  check: {
    title: 'Retape-le pour vérifier',
    note: 'Tu peux aussi le coller.',
    action: 'Vérifier',
    other: 'Le revoir',
  },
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

/** A way's key: what a tap does, in a word. `main` is the solid key. */
export interface SecondStepKey {
  label: string
  main: boolean
}

interface SecondStepWay {
  /** What it is, in a few words under its name. */
  hint: string
  /** In place: the tick and « Actif » are shown. */
  on: boolean
  key?: SecondStepKey
}

const ADD: SecondStepKey = { label: 'Ajouter', main: true }

/**
 * The four ways of « Double authentification », on the web and in the app
 * (the owner, 2026-12-25: names and discs alone were not clear): what each
 * is, whether it is in place, and its key in a word.
 */
export function secondStepLines(status?: {
  totp: boolean
  passkeys: number
  recoveryCodesLeft: number
}): Record<'email' | 'totp' | 'faceId' | 'codes', SecondStepWay> {
  const passkeys = status?.passkeys ?? 0
  const codes = status?.recoveryCodesLeft ?? 0
  return {
    email: { hint: 'Un code par email', on: true },
    totp: {
      hint: 'Les codes d’une app',
      on: status?.totp ?? false,
      key: status?.totp ? { label: 'Retirer', main: false } : ADD,
    },
    faceId: {
      hint:
        passkeys > 0
          ? `Sur ${passkeys} appareil${passkeys > 1 ? 's' : ''}`
          : 'Sans mot de passe ni code',
      on: passkeys > 0,
      key: passkeys > 0 ? { label: 'Gérer', main: false } : ADD,
    },
    codes: {
      hint:
        codes > 0
          ? `${codes} code${codes > 1 ? 's' : ''} restant${codes > 1 ? 's' : ''}`
          : 'Si le téléphone est perdu',
      on: codes > 0,
      key: codes > 0 ? { label: 'Refaire', main: false } : ADD,
    },
  }
}

const LINKED_DAY = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Europe/Paris',
})

/**
 * Sécurité › « Google » (#896, #1520), the same in the app and on the web:
 * the state in a word under the two joined discs, and a few words under it.
 */
export function googleLinkWords(linkedAt: string | Date | null | undefined): {
  linked: boolean
  state: string
  about: string
} {
  if (!linkedAt)
    return {
      linked: false,
      state: 'Pas encore lié',
      about: 'Entrer dans Capi avec Google',
    }
  return {
    linked: true,
    state: 'Lié',
    about: `depuis le ${LINKED_DAY.format(new Date(linkedAt))}`,
  }
}
