import { queryOptions } from '@tanstack/react-query'
import {
  authControllerChangePassword,
  oidcControllerIdentities,
  oidcControllerUnlink,
  secondFactorControllerConfirmTotp,
  secondFactorControllerRegenerateRecoveryCodes,
  secondFactorControllerRemoveTotp,
  secondFactorControllerSetupTotp,
  secondFactorControllerStatus,
  sessionsControllerList,
  sessionsControllerRevoke,
  userKeysControllerConfirmRecoveryKey,
  userKeysControllerCreateRecoveryKey,
} from '#/api'
import { dataKeyQuery, dataOf, queryClient } from '#/lib/queries'

/** Where the account is signed in (#217). */
export const sessionsQuery = queryOptions({
  queryKey: ['sessions'],
  queryFn: () => dataOf(sessionsControllerList<true>()),
  staleTime: 0,
})

/** That device is signed out at its next renewal, within 15 minutes. */
export async function endSession(id: string) {
  await sessionsControllerRevoke<true>({ path: { id } })
  await queryClient.invalidateQueries({ queryKey: sessionsQuery.queryKey })
}

/** The ways through the second step (#566). */
export const secondFactorQuery = queryOptions({
  queryKey: ['second-factor'],
  queryFn: () => dataOf(secondFactorControllerStatus<true>()),
  staleTime: 0,
})
const secondFactorChanged = () =>
  queryClient.invalidateQueries({ queryKey: secondFactorQuery.queryKey })

export const setupTotp = () => dataOf(secondFactorControllerSetupTotp<true>())

/** The app's first code: it is on, with the recovery codes when none existed. */
export async function confirmTotp(code: string) {
  const { recoveryCodes } = await dataOf(
    secondFactorControllerConfirmTotp<true>({ body: { code } }),
  )
  await secondFactorChanged()
  return recoveryCodes
}

export async function removeTotp() {
  await secondFactorControllerRemoveTotp<true>()
  await secondFactorChanged()
}

/** Ten new codes, shown once; the old ones stop working. */
export async function newRecoveryCodes() {
  const { recoveryCodes } = await dataOf(
    secondFactorControllerRegenerateRecoveryCodes<true>(),
  )
  await secondFactorChanged()
  return recoveryCodes
}

/** A new recovery key, shown once; it replaces the one before. */
export const createRecoveryKey = async () =>
  (await dataOf(userKeysControllerCreateRecoveryKey<true>())).recoveryKey

/** Typed back: the key is kept, the app stops asking. */
export async function confirmRecoveryKey(recoveryKey: string) {
  await userKeysControllerConfirmRecoveryKey<true>({ body: { recoveryKey } })
  await queryClient.invalidateQueries({ queryKey: dataKeyQuery.queryKey })
}

/** Every other session is ended; this one stays signed in. */
export const changePassword = (body: {
  currentPassword: string
  newPassword: string
  revokeAccessTokens: boolean
}) => authControllerChangePassword<true>({ body })

/** The outside accounts linked to this account: Google, or nothing (#896). */
export const identitiesQuery = queryOptions({
  queryKey: ['oidc-identities'],
  queryFn: () => dataOf(oidcControllerIdentities<true>()),
  staleTime: 0,
})
export const identitiesChanged = () =>
  queryClient.invalidateQueries({ queryKey: identitiesQuery.queryKey })

/** The password and the second step stay: only Google stops signing in. */
export async function unlinkGoogle() {
  await oidcControllerUnlink<true>({ path: { provider: 'google' } })
  await identitiesChanged()
}
