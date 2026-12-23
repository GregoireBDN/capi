import { queryOptions } from '@tanstack/react-query'
import { MINUTE_MS } from '@capi/shared/durations'
import {
  userKeysControllerConfirmRecoveryKey,
  userKeysControllerCreateRecoveryKey,
  userKeysControllerStatus,
  userKeysControllerUnlock,
} from '#/api'
import { unwrap } from '#/lib/queries'

/** The signed-in user's data key (ADR 0011 B1, #745): never the key itself. */
export const dataKeyKeys = { all: ['data-key'] as const }

export const dataKeyQuery = queryOptions({
  queryKey: dataKeyKeys.all,
  queryFn: () => unwrap(userKeysControllerStatus({ throwOnError: false })),
  staleTime: MINUTE_MS,
})

/** A new recovery key, shown once (fresh session needed). */
export const createRecoveryKey = async () =>
  (await unwrap(userKeysControllerCreateRecoveryKey({ throwOnError: false })))
    .recoveryKey

export const confirmRecoveryKey = (recoveryKey: string) =>
  unwrap(
    userKeysControllerConfirmRecoveryKey({
      body: { recoveryKey },
      throwOnError: false,
    }),
  )

export const unlockDataKey = (body: {
  password?: string
  recoveryKey?: string
}) => unwrap(userKeysControllerUnlock({ body, throwOnError: false }))

/** Same reading as the API: case, spaces and dashes ignored, O as 0, I/L as 1. */
export function sameRecoveryKey(a: string, b: string): boolean {
  const clean = (value: string) =>
    value
      .toUpperCase()
      .replace(/[\s-]/g, '')
      .replace(/O/g, '0')
      .replace(/[IL]/g, '1')
  return clean(a) === clean(b)
}
