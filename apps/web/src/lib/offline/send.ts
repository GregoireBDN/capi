import { ApiRequestError } from '#/lib/queries'
import { dropEntry, markRefused, markSent, readQueue } from './queue'
import type { PendingEntry, PendingFields } from './queue'

/** The API calls of a run, given by `OfflineSender` (and by the tests). */
export interface EntryApi {
  /** Id of the signed-in user, null when the session is over. */
  me: () => Promise<string | null>
  send: (
    key: string,
    fields: PendingFields,
  ) => Promise<{ id: string; created: boolean; toConfirm: boolean }>
  update: (id: string, fields: PendingFields) => Promise<unknown>
  remove: (id: string) => Promise<unknown>
}

export interface SendReport {
  sent: number
  toConfirm: number
  refused: number
  /** Entries still to send later (the refused ones wait for the user). */
  left: number
}

const LOCK = 'capi-offline-send'
const NOT_FOUND = 404
const SERVER_ERROR = 500
/** Answers that say nothing of the entry: signed out, locked, too many. */
const NOT_NOW = new Set([401, 403, 408, 423, 429])

/** What an answer means for the entry and the ones after it. */
type Outcome = 'sent' | 'to-confirm' | 'refused' | 'removed' | 'later' | 'stop'

/** The request got no answer from the API: the server cannot be reached. */
export function unreachable(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.status === null || [502, 503, 504].includes(error.status))
  )
}

const goneIsFine = (error: unknown) => {
  if (error instanceof ApiRequestError && error.status === NOT_FOUND) return
  throw error
}

async function deliver(
  api: EntryApi,
  entry: PendingEntry,
): Promise<{ toConfirm: boolean }> {
  const answer = await api.send(entry.id, entry.fields)
  if (entry.removed) await api.remove(answer.id).catch(goneIsFine)
  // An earlier send had arrived, before the user corrected the entry.
  else if (!answer.created && entry.edits !== entry.sentAt) {
    await api.update(answer.id, entry.fields).catch(goneIsFine)
  }
  return answer
}

async function sendOne(
  api: EntryApi,
  userId: string,
  id: string,
): Promise<Outcome> {
  const entry = await markSent(userId, id)
  if (!entry) return 'removed'
  try {
    const { toConfirm } = await deliver(api, entry)
    // Changed while it was being sent: the next run sends the change.
    if (!(await dropEntry(entry))) return 'later'
    if (entry.removed) return 'removed'
    return toConfirm ? 'to-confirm' : 'sent'
  } catch (error) {
    if (!(error instanceof ApiRequestError)) throw error
    if (unreachable(error) || NOT_NOW.has(error.status!)) return 'stop'
    // Only this entry may be in trouble: the next ones still go.
    if (error.status! >= SERVER_ERROR) return 'later'
    // Refused, so never written: nothing to delete there.
    if (entry.removed) {
      await dropEntry(entry)
      return 'removed'
    }
    await markRefused(userId, id, {
      status: error.status!,
      message: error.apiMessage,
    })
    return 'refused'
  }
}

/** Sends what waits, in order, one at a time. */
async function sendAll(userId: string, api: EntryApi): Promise<SendReport> {
  const report = { sent: 0, toConfirm: 0, refused: 0, left: 0 }
  const waiting = (await readQueue(userId)).filter((entry) => !entry.refusal)
  if (waiting.length === 0) return report
  report.left = waiting.length
  // Another user may have signed in from another tab: their session must
  // never receive these entries.
  const me = await api.me().catch(() => null)
  if (me !== userId) return report
  for (const { id } of waiting) {
    const outcome = await sendOne(api, userId, id)
    if (outcome === 'stop') break
    if (outcome === 'later') continue
    report.left -= 1
    if (outcome === 'sent' || outcome === 'to-confirm') report.sent += 1
    if (outcome === 'to-confirm') report.toConfirm += 1
    if (outcome === 'refused') report.refused += 1
  }
  return report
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
