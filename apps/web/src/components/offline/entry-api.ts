import {
  authControllerMe,
  captureControllerSendOffline,
  transactionsControllerRemoveManual,
} from '#/api'
import { updateManualExpense } from '#/components/transactions'
import { SECOND_MS } from '@capi/shared/durations'
import type { EntryApi } from '#/lib/offline/send'
import { unwrap } from '#/lib/queries'

/** Some networks hold a request instead of failing it. */
const TIMEOUT_MS = 10 * SECOND_MS
const options = () => ({
  throwOnError: false as const,
  signal: AbortSignal.timeout(TIMEOUT_MS),
})

/** The API calls that send what waits on the phone (#1294). */
export const entryApi: EntryApi = {
  me: async () => (await unwrap(authControllerMe(options()))).id,
  send: (key, fields) =>
    unwrap(
      captureControllerSendOffline({ body: { ...fields, key }, ...options() }),
    ),
  update: updateManualExpense,
  remove: (id) =>
    unwrap(transactionsControllerRemoveManual({ path: { id }, ...options() })),
}
