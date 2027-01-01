/**
 * Why « Créer mon compte » did not pass (#546, #1916, #1922), the same on the
 * web and in the app: a drawing, a few words, and the way out on the button.
 * The API gives one answer for a spent link and a used address, so a shared
 * link can't be used to ask who has an account: its screen (`email`) never
 * says which of the two it is.
 */
export type SignUpTrouble = 'link' | 'email' | 'offline' | 'server'

export const SIGN_UP_TROUBLES: Record<
  SignUpTrouble,
  { title: string; action: string }
> = {
  link: { title: 'Ce lien ne marche plus', action: 'Se connecter' },
  email: { title: 'Compte non créé', action: 'Se connecter' },
  offline: { title: 'Pas de réseau', action: 'Réessayer' },
  server: { title: 'Capi ne répond pas', action: 'Réessayer' },
}

const BAD_REQUEST = 400
const SERVER_ERROR = 500

/**
 * The trouble of an answer's status (0: no answer at all), or null when the
 * form itself says it (too many tries). `offline` is what the device says of
 * its network, `ownEmail` a shared link, whose guest typed the address.
 */
export function signUpTrouble(
  status: number,
  { ownEmail, offline }: { ownEmail: boolean; offline: boolean },
): SignUpTrouble | null {
  if (status === 0) return offline ? 'offline' : 'server'
  if (status >= SERVER_ERROR) return 'server'
  if (status !== BAD_REQUEST) return null
  return ownEmail ? 'email' : 'link'
}

/** Trying again can work: the others need the sign-in. */
export const mayTryAgain = (trouble: SignUpTrouble) =>
  trouble === 'offline' || trouble === 'server'

/** Under « Se connecter », for who has no account yet. */
export const askForLink = (invitedBy?: string | null) =>
  invitedBy ? `Ou demande un lien à ${invitedBy}` : 'Ou demande un nouveau lien'

/** Under « Compte non créé »: both causes, always. */
export const EMAIL_OR_LINK = 'Email déjà pris ou lien expiré'

export const CHANGE_EMAIL = 'Changer d’email'
