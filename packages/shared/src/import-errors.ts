/**
 * Why an import was refused (#431, #433), in French, for the web and the
 * phone. The API's own messages are English and never shown; a refusal
 * without a status never got an answer.
 */

import type { ApiRefusal } from './crypto-sources'

export type { ApiRefusal }

const NETWORK = 'Pas de connexion, réessayez'
const SESSION = 'Session expirée, reconnectez-vous'
const SERVER = 'Ça n’a pas marché, réessayez'

/** Start of the API's 400 for a file no format reads (#431). */
const UNRECOGNISED = 'Unrecognised CSV format'

/** Whether a failed preview is a file of a format the app does not know yet. */
export function isUnrecognisedFormat(refusal: ApiRefusal | null): boolean {
  return (
    refusal?.status === 400 &&
    (refusal.apiMessage ?? '').startsWith(UNRECOGNISED)
  )
}

/** A PDF Capi cannot read: pointing to Claude only while « Assistant IA » is on. */
function unreadablePdf(assistant: boolean) {
  return assistant
    ? {
        otherFormat: 'PDF du CIC seulement : passez par Claude',
        noText: 'Ce PDF est une image : passez par Claude',
      }
    : {
        otherFormat: 'Seuls les PDF du CIC sont lus',
        noText: 'Ce PDF est une image, Capi ne peut pas le lire',
      }
}

type PdfWords = ReturnType<typeof unreadablePdf>

/**
 * What a refused file (400) says, the first sentence of the API that matches:
 * `starts` at its beginning, `has` anywhere in it.
 */
const REFUSED_FILES: readonly {
  starts?: string
  has?: string
  text: (message: string, pdf: PdfWords) => string
}[] = [
  {
    starts: UNRECOGNISED,
    text: () => 'Ce fichier n’est dans aucun format connu.',
  },
  {
    starts: 'The file has more than',
    text: () => 'Plus de 20 000 lignes : exportez une période plus courte',
  },
  { starts: 'Unrecognised PDF format', text: (_, pdf) => pdf.otherFormat },
  { has: 'holds no text', text: (_, pdf) => pdf.noText },
  { has: 'password', text: () => 'Ce PDF a un mot de passe' },
  {
    has: 'does not add up',
    text: () => 'Relevé mal lu : essayez l’export CSV',
  },
  {
    has: 'no statement for this kind',
    text: () => 'Ce relevé n’a pas ce compte, choisissez-en un autre',
  },
  {
    has: 'several statements',
    text: () => 'Relevé à plusieurs comptes : essayez l’export CSV',
  },
  {
    has: 'holds several accounts',
    text: () => 'Plusieurs comptes dans ce fichier : exportez-les un par un',
  },
  { has: 'The PDF', text: () => 'Ce PDF n’a pas pu être lu' },
  {
    has: 'investment movements',
    text: () => 'C’est un fichier de placements, pas de compte bancaire',
  },
  {
    starts: 'Missing column',
    text: () => 'Il manque une colonne',
  },
  { starts: 'The file is empty', text: () => 'Le fichier est vide' },
  {
    has: 'not valid UTF-8',
    text: () => 'Format de fichier pas reconnu',
  },
  {
    starts: 'Not a CIC CSV export',
    text: (message) =>
      message.includes('empty')
        ? 'Le fichier est vide'
        : 'Ce fichier n’est pas un export CSV CIC',
  },
  {
    has: 'checking or savings',
    text: () => 'Choisissez un compte bancaire',
  },
  {
    has: 'archived',
    text: () => 'Ce compte est archivé',
  },
  {
    has: 'accountId',
    text: () => 'Compte introuvable, rechargez la page',
  },
]

function refusedFileMessage(message: string, pdf: PdfWords): string {
  const found = REFUSED_FILES.find(
    ({ starts, has }) =>
      (starts !== undefined && message.startsWith(starts)) ||
      (has !== undefined && message.includes(has)),
  )
  return found?.text(message, pdf) ?? 'Fichier illisible : prenez l’export CSV'
}

/**
 * French message for a failed `POST /imports/preview`; `assistant`: the
 * user has « Assistant IA » on (#1053), so a PDF Capi cannot read points
 * to Claude.
 */
export function uploadErrorMessage(
  refusal: ApiRefusal | null,
  assistant = false,
): string {
  if (!refusal || refusal.status === null) {
    return NETWORK
  }
  switch (refusal.status) {
    case 400:
      return refusedFileMessage(
        refusal.apiMessage ?? '',
        unreadablePdf(assistant),
      )
    case 401:
      return SESSION
    case 413:
      return 'Ce fichier dépasse 5 Mo'
    case 415:
      return 'Pas envoyé, réessayez'
    case 502:
    case 503:
    case 504:
      return NETWORK
    default:
      return SERVER
  }
}

/** The file itself refused, or the session over: sent again, the same answer. */
const SAME_AGAIN = [400, 401, 413]

/** Whether a file that could not be read may be read by asking again (#1888). */
export const mayReadAgain = (refusal: ApiRefusal | null): boolean =>
  !SAME_AGAIN.includes(refusal?.status ?? 0)

/**
 * A failure over the key that tries again: what is wrong, without « réessayez »
 * which the key says; `offline`: nobody answered.
 */
export const troubleWords = (message: string) => ({
  words: message.replace(/, réessayez$/, ''),
  offline: message === NETWORK,
})

/** French message for a failed `POST /import-profiles`. */
export function profileErrorMessage(refusal: ApiRefusal | null): string {
  if (!refusal || refusal.status === null) {
    return NETWORK
  }
  const message = refusal.apiMessage ?? ''
  switch (refusal.status) {
    case 409:
      return 'Un format enregistré lit déjà ces colonnes.'
    case 400:
      if (message.includes('already read without a profile')) {
        return 'Ce fichier est déjà reconnu : importez-le directement.'
      }
      if (message.includes('amount') || message.includes('debit')) {
        return 'Choisissez une colonne de montant, ou une colonne de débit et une de crédit.'
      }
      if (message.includes('already mapped')) {
        return 'Une même colonne est choisie deux fois.'
      }
      return 'Ce format n’a pas pu être enregistré : vérifiez les colonnes choisies.'
    case 401:
      return SESSION
    default:
      return refusal.status >= 502 && refusal.status <= 504 ? NETWORK : SERVER
  }
}

/** French message for a failed commit. */
export function commitErrorMessage(refusal: ApiRefusal | null): string {
  if (!refusal || refusal.status === null) {
    return NETWORK
  }
  switch (refusal.status) {
    case 409:
      return refusal.apiMessage?.includes('outdated')
        ? 'Aperçu périmé : importez à nouveau le fichier'
        : 'Import déjà validé'
    case 404:
      return 'Aperçu périmé : importez à nouveau le fichier'
    case 400:
      return 'Aperçu périmé : importez à nouveau le fichier'
    case 401:
      return SESSION
    default:
      return refusal.status >= 502 && refusal.status <= 504 ? NETWORK : SERVER
  }
}

/** Generic French message for the other calls (accounts, history, delete). */
export function genericErrorMessage(refusal: ApiRefusal | null): string {
  if (!refusal || refusal.status === null) {
    return NETWORK
  }
  if (refusal.status === 401) return SESSION
  if (refusal.status === 404) return 'Cet import n’existe plus'
  return refusal.status >= 502 && refusal.status <= 504 ? NETWORK : SERVER
}

/** French message for a failed `PUT /imports/:id/lines/:lineNumber` (#433). */
export function fixLineErrorMessage(refusal: ApiRefusal | null): string {
  if (!refusal || refusal.status === null) {
    return NETWORK
  }
  switch (refusal.status) {
    case 400:
      return 'Ces valeurs ne sont pas valides : vérifiez la date, le montant et le libellé.'
    case 404:
      return 'Cette ligne ou cet aperçu n’existe plus : importez à nouveau le fichier.'
    case 409:
      return refusal.apiMessage?.includes('outdated')
        ? 'Aperçu périmé : importez à nouveau le fichier'
        : 'Import déjà validé'
    case 401:
      return SESSION
    default:
      return refusal.status >= 502 && refusal.status <= 504 ? NETWORK : SERVER
  }
}
