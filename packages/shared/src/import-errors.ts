/**
 * Why an import was refused (#431, #433), in French, for the web and the
 * phone. The API's own messages are English and never shown; a refusal
 * without a status never got an answer.
 */

import type { ApiRefusal } from './crypto-sources'

export type { ApiRefusal }

const NETWORK =
  'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.'
const SESSION = 'Votre session a expiré. Reconnectez-vous puis réessayez.'
const SERVER = 'Le serveur a rencontré une erreur. Réessayez dans un instant.'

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
        otherFormat:
          'Capi ne lit que les relevés PDF du CIC. Pour un autre document, passez par Claude.',
        noText:
          'Ce PDF ne contient pas de texte (document scanné ?) : passez par Claude.',
      }
    : {
        otherFormat: 'Capi ne lit que les relevés PDF du CIC.',
        noText: 'Ce PDF ne contient pas de texte (document scanné ?).',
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
    text: () =>
      'Le fichier dépasse 20 000 lignes : exportez une période plus courte.',
  },
  { starts: 'Unrecognised PDF format', text: (_, pdf) => pdf.otherFormat },
  { has: 'holds no text', text: (_, pdf) => pdf.noText },
  { has: 'password', text: () => 'Ce PDF est protégé par un mot de passe.' },
  {
    has: 'does not add up',
    text: () =>
      'Ce relevé n’a pas pu être lu sans erreur : rien n’a été importé. Utilisez l’export CSV.',
  },
  {
    has: 'no statement for this kind',
    text: () =>
      'Ce relevé ne contient aucun compte de ce type : vérifiez le compte choisi.',
  },
  {
    has: 'several statements',
    text: () =>
      'Ce relevé contient plusieurs comptes de ce type : utilisez l’export CSV.',
  },
  { has: 'The PDF', text: () => 'Ce PDF n’a pas pu être lu.' },
  {
    has: 'investment movements',
    text: () =>
      'Ce fichier contient des mouvements de placement : il ne s’importe pas sur un compte bancaire.',
  },
  {
    starts: 'Missing column',
    text: () =>
      'Il manque à ce fichier une colonne du format enregistré pour cette source.',
  },
  { starts: 'The file is empty', text: () => 'Le fichier est vide.' },
  {
    has: 'not valid UTF-8',
    text: () =>
      'Le fichier n’est pas dans l’encodage attendu par son format enregistré.',
  },
  {
    starts: 'Not a CIC CSV export',
    text: (message) =>
      message.includes('empty')
        ? 'Le fichier est vide.'
        : 'Ce fichier n’est pas un export CSV CIC. Téléchargez les opérations au format CSV depuis votre espace CIC.',
  },
  {
    has: 'checking or savings',
    text: () =>
      'Ce compte ne peut pas recevoir d’import : choisissez un compte courant ou un livret.',
  },
  {
    has: 'archived',
    text: () => 'Ce compte est archivé : il ne peut plus recevoir d’import.',
  },
  {
    has: 'accountId',
    text: () => 'Compte introuvable. Rechargez la page puis réessayez.',
  },
]

function refusedFileMessage(message: string, pdf: PdfWords): string {
  const found = REFUSED_FILES.find(
    ({ starts, has }) =>
      (starts !== undefined && message.startsWith(starts)) ||
      (has !== undefined && message.includes(has)),
  )
  return (
    found?.text(message, pdf) ??
    'Le fichier n’a pas pu être lu. Vérifiez qu’il s’agit bien d’un export CSV de votre banque.'
  )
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
      return 'Le fichier dépasse la taille maximale de 5 Mo.'
    case 415:
      return 'Le fichier n’a pas pu être envoyé. Réessayez.'
    case 502:
    case 503:
    case 504:
      return NETWORK
    default:
      return SERVER
  }
}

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
        ? 'Cet aperçu est périmé : importez à nouveau le fichier.'
        : 'Cet import a déjà été validé.'
    case 404:
      return 'Cet aperçu a expiré : importez à nouveau le fichier.'
    case 400:
      return 'Certains choix ne sont plus valides : importez à nouveau le fichier.'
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
  if (refusal.status === 404) return 'Cet import n’existe plus.'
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
        ? 'Cet aperçu est périmé : importez à nouveau le fichier.'
        : 'Cet import a déjà été validé.'
    case 401:
      return SESSION
    default:
      return refusal.status >= 502 && refusal.status <= 504 ? NETWORK : SERVER
  }
}
