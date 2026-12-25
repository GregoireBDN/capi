import { RETRY_MS, sendWaiting } from '@capi/shared/offline-queue'
import type { EntryApi, SendReport } from '@capi/shared/offline-queue'
import { AppState } from 'react-native'
import {
  authControllerMe,
  captureControllerSendOffline,
  transactionsControllerRemoveManual,
  transactionsControllerUpdateManual,
} from '#/api'
import { queue } from '#/lib/offline/phone'
import { dataOf } from '#/lib/queries'
import { refusal } from '#/lib/refusal'

/** The API calls that send what waits on the phone (#1353). */
const entryApi: EntryApi = {
  me: async () => (await dataOf(authControllerMe<true>())).id,
  send: (key, fields) =>
    dataOf(captureControllerSendOffline<true>({ body: { ...fields, key } })),
  update: (id, body) =>
    dataOf(transactionsControllerUpdateManual<true>({ path: { id }, body })),
  remove: (id) => transactionsControllerRemoveManual<true>({ path: { id } }),
}

const failureOf = (error: unknown) => {
  const read = refusal(error)
  return read && { status: read.status, message: read.apiMessage }
}

const inFront = () => AppState.currentState === 'active'

/**
 * Sends what `userId` has waiting, and tries again while something is left
 * and Capi stays in front: an iPhone sends nothing from the background.
 */
export function createSender(
  userId: string,
  onReport: (report: SendReport) => void,
) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let tries = 0
  let running = false
  let stopped = false

  function schedule() {
    clearTimeout(timer)
    if (stopped || !inFront()) return
    const wait = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)]
    timer = setTimeout(() => void run(), wait)
    tries += 1
  }

  async function run() {
    if (running || stopped) return
    running = true
    try {
      const report = await sendWaiting(userId, {
        api: entryApi,
        queue: queue.hold(userId),
        failureOf,
      })
      onReport(report)
      if (report.left > 0) schedule()
    } catch {
      // The phone's files could not be read: asked again on the next return.
    } finally {
      running = false
    }
  }

  return {
    /** The app is back in front: at once, then the short waits. */
    retryNow() {
      if (!inFront()) return clearTimeout(timer)
      tries = 0
      void run()
    },
    /** The user kept or changed an entry (a run changes the queue too). */
    queueChanged() {
      if (running) return
      tries = 0
      schedule()
    },
    stop() {
      stopped = true
      clearTimeout(timer)
    },
  }
}
