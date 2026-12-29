import { categoryRefusal } from '@capi/shared/categories'
import { ApiRequestError } from '#/lib/queries'

/** French message for a failed category request (API messages stay in logs). */
export function categoryErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 401) return 'Session expirée, reconnectez-vous'
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return (
    categoryRefusal({ status: error.status, apiMessage: error.apiMessage }) ??
    'Ça n’a pas marché, réessayez'
  )
}
