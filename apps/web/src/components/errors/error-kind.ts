import { isNetworkError } from '#/lib/network-error'
import { ApiRequestError } from '#/lib/queries'

/**
 * The kinds of error Capi has a screen for (#1296), each with its own
 * illustration in `public/errors/<kind>.svg`.
 */
export type ErrorKind =
  | 'page'
  | 'gone'
  | 'offline'
  | 'server'
  | 'unexpected'
  | 'forbidden'
  | 'limited'
  | 'link'

/** A few words each, never a sentence of explanation nor the error's own. */
export const ERROR_TITLES: Record<ErrorKind, string> = {
  page: 'Page introuvable',
  gone: 'Ça n’existe plus',
  offline: 'Hors ligne',
  server: 'Capi ne répond pas',
  unexpected: 'Une erreur est survenue',
  forbidden: 'Accès réservé',
  limited: 'Trop d’essais',
  link: 'Lien expiré',
}

/** Kinds where trying again can work; the others need another way out. */
export function isRetryable(kind: ErrorKind): boolean {
  return (
    kind === 'offline' ||
    kind === 'server' ||
    kind === 'unexpected' ||
    kind === 'limited'
  )
}

const KIND_BY_STATUS: Partial<Record<number, ErrorKind>> = {
  // 400: an id in the address that is not one.
  400: 'gone',
  403: 'forbidden',
  404: 'gone',
  408: 'server',
  410: 'gone',
  429: 'limited',
  502: 'server',
  503: 'server',
  504: 'server',
}

/**
 * The status of a failed session check (`SessionUnavailableError`), read from
 * its message: an error thrown during SSR reaches the browser with its
 * message only. 0 is an API that gave no answer.
 */
function sessionCheckStatus(error: unknown): number | null {
  if (!(error instanceof Error)) return null
  const match = /^Session check unavailable \((\d+|no response)\)$/.exec(
    error.message,
  )
  if (!match) return null
  return Number(match[1]) || 0
}

/** Which screen `error` gets. */
export function errorKindOf(error: unknown): ErrorKind {
  if (isNetworkError(error)) return 'offline'
  if (error instanceof ApiRequestError) {
    // No response at all: the server could not be reached.
    if (error.status === null) return 'offline'
    return KIND_BY_STATUS[error.status] ?? 'unexpected'
  }
  const status = sessionCheckStatus(error)
  if (status === null) return 'unexpected'
  if (status === 429) return 'limited'
  return 'server'
}
