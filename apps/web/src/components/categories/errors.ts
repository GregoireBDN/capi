import { categoryRefusal } from '@capi/shared/categories'
import { ApiRequestError } from '#/lib/queries'

/** French message for a failed category request (API messages stay in logs). */
export function categoryErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
  }
  if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  if (error.status === 429)
    return 'Trop de requêtes. Réessayez dans un instant.'
  return (
    categoryRefusal({ status: error.status, apiMessage: error.apiMessage }) ??
    'Une erreur est survenue. Réessayez.'
  )
}
