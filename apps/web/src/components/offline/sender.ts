import { MINUTE_MS, SECOND_MS } from '@capi/shared/durations'
import { isOffline } from '#/lib/network-error'
import { sendPending } from '#/lib/offline/send'
import type { SendReport } from '#/lib/offline/send'
import { entryApi } from './entry-api'

/** Between two tries while Capi stays in front: longer each time. */
const RETRY_MS = [
  15 * SECOND_MS,
  30 * SECOND_MS,
  MINUTE_MS,
  2 * MINUTE_MS,
  5 * MINUTE_MS,
]

const hidden = () => document.visibilityState === 'hidden'

/** Sends what `userId` has waiting, and tries again while something is left. */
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
    if (stopped || hidden()) return
    const wait = RETRY_MS[Math.min(tries, RETRY_MS.length - 1)]
    timer = setTimeout(() => void run(), wait)
    tries += 1
  }

  async function run() {
    if (running || stopped) return
    if (isOffline()) return schedule()
    running = true
    try {
      const report = await sendPending(userId, entryApi)
      if (!report) return
      onReport(report)
      if (report.left > 0) schedule()
    } catch {
      // No store in this browser (private mode): nothing waits either.
    } finally {
      running = false
    }
  }

  return {
    /** The network, or the app, is back: at once, then the short waits. */
    retryNow() {
      if (hidden()) return clearTimeout(timer)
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
