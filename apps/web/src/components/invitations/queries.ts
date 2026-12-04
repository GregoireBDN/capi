import { queryOptions } from '@tanstack/react-query'
import {
  invitationsControllerCancel,
  invitationsControllerCreate,
  invitationsControllerList,
  invitationsControllerResend,
} from '#/api'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const invitationKeys = { all: ['invitations'] as const }

/** The admin's pending invitations (#546). */
export const invitationsQuery = queryOptions({
  queryKey: invitationKeys.all,
  queryFn: () => unwrap(invitationsControllerList({ throwOnError: false })),
  staleTime: 0,
})

export const createInvitation = (body: { name: string; email: string }) =>
  unwrap(invitationsControllerCreate({ body, throwOnError: false }))

export const resendInvitation = (id: string) =>
  unwrap(invitationsControllerResend({ path: { id }, throwOnError: false }))

export const cancelInvitation = (id: string) =>
  unwrap(invitationsControllerCancel({ path: { id }, throwOnError: false }))

/** French message for a failed invitation request. */
export function invitationErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Connexion impossible. Vérifiez votre réseau et réessayez.'
  }
  if (error.status === 409) return 'Un compte utilise déjà cet email.'
  if (error.status === 404) return 'Cette invitation n’existe plus.'
  if (error.status === 400) return 'Vérifiez le nom et l’email.'
  if (error.status === 429)
    return 'Trop de requêtes. Réessayez dans un instant.'
  return 'Une erreur est survenue. Réessayez.'
}
