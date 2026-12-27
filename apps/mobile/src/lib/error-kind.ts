/** The kinds of error with a screen of their own, as on the web (#1296). */
export type ErrorKind =
  | 'page'
  | 'gone'
  | 'offline'
  | 'server'
  | 'unexpected'
  | 'forbidden'
  | 'limited'
  | 'link'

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

const KIND_BY_STATUS: Partial<Record<number, ErrorKind>> = {
  // 0: no answer at all; `LoadError` asks the phone whether it has a network.
  0: 'server',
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

/** Which screen an `ApiError`'s status gets. */
export const errorKind = (status: number): ErrorKind =>
  KIND_BY_STATUS[status] ?? 'unexpected'
