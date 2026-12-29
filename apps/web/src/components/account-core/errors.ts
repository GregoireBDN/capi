import { ApiRequestError } from '#/lib/queries'

/** French message for a failed account request (create, rename, archive). */
export function accountErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 401) return 'Session expirée, reconnectez-vous'
  if (error.status === 404) return 'Ce compte n’existe plus'
  if (error.status === 400) return 'Vérifiez le nom et le type'
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}

/** French message for a failed snapshot request (API messages stay in logs). */
export function snapshotErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 401) return 'Session expirée, reconnectez-vous'
  if (error.status === 404) return 'Cette valeur n’existe plus'
  if (error.status === 400) {
    return 'Vérifiez la date et les montants'
  }
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}
