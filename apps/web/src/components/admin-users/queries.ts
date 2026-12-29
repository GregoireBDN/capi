import { queryOptions } from '@tanstack/react-query'
import {
  adminUsersControllerAddTester,
  adminUsersControllerList,
  adminUsersControllerReactivate,
  adminUsersControllerRemove,
  adminUsersControllerRemoveTester,
  adminUsersControllerSuspend,
  emailAdminControllerStatus,
} from '#/api'
import { ApiRequestError, unwrap } from '#/lib/queries'

export const adminUsersKeys = {
  /** The accounts and the testers' figures (#1683): they change together. */
  admin: ['admin'] as const,
  all: ['admin', 'users'] as const,
}

/** Réglages › Utilisateurs (#560): every account, admin only. */
export const adminUsersQuery = queryOptions({
  queryKey: adminUsersKeys.all,
  queryFn: () => unwrap(adminUsersControllerList({ throwOnError: false })),
  staleTime: 0,
})

/** Who Capi's emails come from and whether SMTP is set up (#677). */
export const emailStatusQuery = queryOptions({
  queryKey: ['email', 'status'] as const,
  queryFn: () => unwrap(emailAdminControllerStatus({ throwOnError: false })),
})

export const suspendUser = (id: string) =>
  unwrap(adminUsersControllerSuspend({ path: { id }, throwOnError: false }))

export const reactivateUser = (id: string) =>
  unwrap(adminUsersControllerReactivate({ path: { id }, throwOnError: false }))

export const removeUser = (id: string) =>
  unwrap(adminUsersControllerRemove({ path: { id }, throwOnError: false }))

/** Counted among the testers from now on, or no longer (#1523). */
export const setTester = (id: string, tester: boolean) =>
  unwrap(
    (tester ? adminUsersControllerAddTester : adminUsersControllerRemoveTester)(
      { path: { id }, throwOnError: false },
    ),
  )

/** French message for a failed admin action. */
export function adminErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError) || error.status === null) {
    return 'Pas de connexion, réessayez'
  }
  if (error.status === 404) return 'Ce compte n’existe plus'
  if (error.status === 409) return 'Pas possible sur ce compte'
  return 'Ça n’a pas marché, réessayez'
}
