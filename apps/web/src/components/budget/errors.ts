import { ApiRequestError } from '#/lib/queries'

/** French message for a failed budget request (API messages stay in logs). */
export function budgetErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 401) return 'Session expirée, reconnectez-vous'
  if (error.status === 404) return 'Cette catégorie n’existe plus'
  if (error.status === 400) {
    return 'Pas de budget pour cette catégorie'
  }
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}
