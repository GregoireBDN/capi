import { sendWaiting, unreachableStatus } from '@capi/shared/offline-queue'
import type { EntryApi, SendReport } from '@capi/shared/offline-queue'
import { ApiRequestError } from '#/lib/queries'
import { dropEntry, markRefused, markSent, readQueue } from './queue'

export type { EntryApi, SendReport } from '@capi/shared/offline-queue'

const LOCK = 'capi-offline-send'

/** The request got no answer from the API: the server cannot be reached. */
export function unreachable(error: unknown): boolean {
  return error instanceof ApiRequestError && unreachableStatus(error.status)
}

/** Sends what waits, in order, one at a time (`@capi/shared/offline-queue`). */
function sendAll(userId: string, api: EntryApi): Promise<SendReport> {
  return sendWaiting(userId, {
    api,
    queue: { read: readQueue, markSent, markRefused, drop: dropEntry },
    failureOf: (error) =>
      error instanceof ApiRequestError
        ? { status: error.status, message: error.apiMessage }
        : null,
  })
}

/** One run at a time across tabs; null when another one is running. */
export function sendPending(
  userId: string,
  api: EntryApi,
): Promise<SendReport | null> {
  if (!('locks' in navigator)) return sendAll(userId, api)
  return navigator.locks.request(LOCK, { ifAvailable: true }, (lock) =>
    lock ? sendAll(userId, api) : null,
  )
}
