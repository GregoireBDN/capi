import {
  invitationsControllerCancel,
  invitationsControllerCreate,
  invitationsControllerResend,
} from '#/api'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const invitationKeys = { all: ['invitations'] as const }

export const createInvitation = (body: { name: string; email?: string }) =>
  unwrap(invitationsControllerCreate({ body, throwOnError: false }))

export const resendInvitation = (id: string) =>
  unwrap(invitationsControllerResend({ path: { id }, throwOnError: false }))

export const cancelInvitation = (id: string) =>
  unwrap(invitationsControllerCancel({ path: { id }, throwOnError: false }))

/** French message for a failed invitation request. */
export function invitationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 409) return 'Un compte utilise déjà cet email'
  if (error.status === 404) return 'Cette invitation n’existe plus'
  if (error.status === 400) return 'Vérifiez le nom et l’email'
  if (error.status === 429) return 'Trop d’essais, réessayez dans un instant'
  return 'Ça n’a pas marché, réessayez'
}
