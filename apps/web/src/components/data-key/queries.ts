import { queryOptions } from '@tanstack/react-query'
import { MINUTE_MS } from '@capi/shared/durations'
import {
  userKeysControllerConfirmRecoveryKey,
  userKeysControllerCreateRecoveryKey,
  userKeysControllerStatus,
  userKeysControllerUnlock,
} from '#/api'
import type { UserKeyStatusDto } from '#/api'
import { lookingAtExample } from '#/lib/example'
import { unwrap } from '#/lib/queries'

/** The signed-in user's data key (ADR 0011 B1, #745): never the key itself. */
export const dataKeyKeys = { all: ['data-key'] as const }

const NO_KEY: UserKeyStatusDto = {
  hasKey: false,
  unlocked: false,
  recoveryKey: 'none',
  passkeysProtected: 0,
  passkeysTotal: 0,
}

export const dataKeyQuery = queryOptions({
  queryKey: dataKeyKeys.all,
  // The example account has no key: nothing in it is locked (#1538).
  queryFn: (): Promise<UserKeyStatusDto> =>
    lookingAtExample()
      ? Promise.resolve(NO_KEY)
      : unwrap(userKeysControllerStatus({ throwOnError: false })),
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
