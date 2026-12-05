import { queryOptions } from '@tanstack/react-query'
import {
  secondFactorControllerConfirmTotp,
  secondFactorControllerRegenerateRecoveryCodes,
  secondFactorControllerRemoveTotp,
  secondFactorControllerSetupTotp,
  secondFactorControllerStatus,
} from '#/api'
import { unwrap } from '#/lib/queries'

export const secondFactorKeys = { all: ['second-factor'] as const }

export const secondFactorQuery = queryOptions({
  queryKey: secondFactorKeys.all,
  queryFn: () => unwrap(secondFactorControllerStatus({ throwOnError: false })),
  staleTime: 0,
})

export const setupTotp = () =>
  unwrap(secondFactorControllerSetupTotp({ throwOnError: false }))

export const confirmTotp = (code: string) =>
  unwrap(
    secondFactorControllerConfirmTotp({ body: { code }, throwOnError: false }),
  )

export const removeTotp = () =>
  unwrap(secondFactorControllerRemoveTotp({ throwOnError: false }))

export const regenerateRecoveryCodes = () =>
  unwrap(secondFactorControllerRegenerateRecoveryCodes({ throwOnError: false }))

/** `JBSWY3DPEHPK3PXP` → `JBSW Y3DP EHPK 3PXP`: easier to type by hand. */
export const groupSecret = (secret: string) =>
  secret.replace(/(.{4})/g, '$1 ').trim()
