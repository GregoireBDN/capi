import { ApiRequestError } from '#/lib/queries'

/** French message for a failed holding request (API messages stay in logs). */
export function holdingErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 401) return 'Session expirée, reconnectez-vous'
  if (error.status === 404) return 'Cette crypto n’existe plus'
  if (error.status === 409) return 'Déjà enregistrée ici : modifiez-la plutôt'
  if (error.status === 400) {
    return 'Vérifiez la quantité et les montants'
  }
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}
