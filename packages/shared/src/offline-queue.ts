import { currentDay } from './calendar'
import type { EntryKind, MoneyDirection } from './manual-entry'
import { formatShortDay } from './period'
import { plural } from './plural'

/**
 * The expenses and income noted while the server could not be reached
 * (#1294 on the web, #1353 in the phone app): what one holds, how it changes
 * until the API answers for it, and the run that sends them. Each app keeps
 * them in its own encrypted store and gives this file its hold on it.
 */

/** What an entry holds: the fields of `POST /api/transactions/manual`. */
export interface PendingFields {
  amountCents: number
  kind: EntryKind
  direction: MoneyDirection
  categoryId: string | null
  bookingDate: string
  label: string | null
  accountId: string
  isOneOff: boolean
  note: string | null
}

/** Why the API refused an entry: it stays, to correct or remove. */
export interface Refusal {
  status: number
  message: string | null
}

export interface PendingValue {
  fields: PendingFields
  addedAt: number
  /** How many times the user changed it. */
  edits: number
  /**
   * `edits` when it was first sent, null if it never left the phone. Its
   * answer may have been lost: the server can already hold it.
   */
  sentAt: number | null
  /** Removed by the user, but the server may hold it: to delete there. */
  removed: boolean
  refusal: Refusal | null
}

export interface PendingEntry extends PendingValue {
  id: string
  version: number
}

/** A new entry. `sent`: it was sent under its key and no answer came back. */
export function keptValue(
  fields: PendingFields,
  sent: boolean,
  now: number = Date.now(),
): PendingValue {
  return {
    fields,
    addedAt: now,
    edits: 0,
    sentAt: sent ? 0 : null,
    removed: false,
    refusal: null,
  }
}

/** The user's correction of an entry: it is sent again. */
export const editedValue = (
  value: PendingValue,
  fields: PendingFields,
): PendingValue => ({
  ...value,
  fields,
  edits: value.edits + 1,
  refusal: null,
})

/** Removed by the user; it stays hidden while the server may hold it. */
export const removedValue = (value: PendingValue): PendingValue => ({
  ...value,
  removed: true,
  refusal: null,
})

/** Written before sending: from now on the server may hold the entry. */
export const sentValue = (value: PendingValue): PendingValue => ({
  ...value,
  sentAt: value.sentAt ?? value.edits,
})

/** Oldest first, as they are sent and shown. */
export const oldestFirst = (entries: PendingEntry[]): PendingEntry[] =>
  [...entries].sort((a, b) => a.addedAt - b.addedAt)

/** The API calls of a run. */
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

/** The hold a run has on the phone's store. */
export interface QueueHold {
  /** Every entry of the user, the removed ones included, oldest first. */
  read: (userId: string) => Promise<PendingEntry[]>
  /** Null when the entry is gone. */
  markSent: (
    userId: string,
    id: string,
  ) => Promise<PendingEntry | null | undefined>
  markRefused: (
    userId: string,
    id: string,
    refusal: Refusal,
  ) => Promise<unknown>
  /** Forgets an entry, unless it changed since `version`: then false. */
  drop: (entry: Pick<PendingEntry, 'id' | 'version'>) => Promise<boolean>
}

/** What a failed call says, read from each app's own error. */
export interface CallFailure {
  /** The HTTP status; null when no answer came at all. */
  status: number | null
  message: string | null
}

export interface SendRun {
  api: EntryApi
  queue: QueueHold
  /** Null for an error that is not an answer of the API: it is thrown on. */
  failureOf: (error: unknown) => CallFailure | null
}

export interface SendReport {
  sent: number
  toConfirm: number
  refused: number
  /** Entries still to send later (the refused ones wait for the user). */
  left: number
}

const NOT_FOUND = 404
const SERVER_ERROR = 500
const GATEWAY_ERRORS = [502, 503, 504]
/**
 * Answers that say nothing of the entry: signed out, locked, too many, or an
 * app the API no longer serves (426, #1500).
 */
const NOT_NOW = new Set([401, 403, 408, 423, 426, 429])

/** What an answer means for the entry and the ones after it. */
type Outcome = 'sent' | 'to-confirm' | 'refused' | 'removed' | 'later' | 'stop'

/** No answer, or a gateway's: the server cannot be reached. */
export const unreachableStatus = (status: number | null): boolean =>
  status === null || GATEWAY_ERRORS.includes(status)

async function deliver(
  { api, failureOf }: SendRun,
  entry: PendingEntry,
): Promise<{ toConfirm: boolean }> {
  const goneIsFine = (error: unknown) => {
    if (failureOf(error)?.status === NOT_FOUND) return
    throw error
  }
  const answer = await api.send(entry.id, entry.fields)
  if (entry.removed) await api.remove(answer.id).catch(goneIsFine)
  // An earlier send had arrived, before the user corrected the entry.
  else if (!answer.created && entry.edits !== entry.sentAt) {
    await api.update(answer.id, entry.fields).catch(goneIsFine)
  }
  return answer
}

async function sendOne(
  run: SendRun,
  userId: string,
  id: string,
): Promise<Outcome> {
  const { queue } = run
  const entry = await queue.markSent(userId, id)
  if (!entry) return 'removed'
  try {
    const { toConfirm } = await deliver(run, entry)
    // Changed while it was being sent: the next run sends the change.
    if (!(await queue.drop(entry))) return 'later'
    if (entry.removed) return 'removed'
    return toConfirm ? 'to-confirm' : 'sent'
  } catch (error) {
    const failure = run.failureOf(error)
    if (!failure) throw error
    const { status } = failure
    if (status === null || unreachableStatus(status) || NOT_NOW.has(status))
      return 'stop'
    // Only this entry may be in trouble: the next ones still go.
    if (status >= SERVER_ERROR) return 'later'
    // Refused, so never written: nothing to delete there.
    if (entry.removed) {
      await queue.drop(entry)
      return 'removed'
    }
    await queue.markRefused(userId, id, { status, message: failure.message })
    return 'refused'
  }
}

/**
 * Sends what waits, in order, one at a time. An entry leaves the phone only
 * on the API's answer; the session must still be `userId`'s.
 */
export async function sendWaiting(
  userId: string,
  run: SendRun,
): Promise<SendReport> {
  const report = { sent: 0, toConfirm: 0, refused: 0, left: 0 }
  const waiting = (await run.queue.read(userId)).filter(
    (entry) => !entry.refusal,
  )
  if (waiting.length === 0) return report
  report.left = waiting.length
  // Another user may have signed in meanwhile: their session must never
  // receive these entries.
  const me = await run.api.me().catch(() => null)
  if (me !== userId) return report
  for (const { id } of waiting) {
    const outcome = await sendOne(run, userId, id)
    if (outcome === 'stop') break
    if (outcome === 'later') continue
    report.left -= 1
    if (outcome === 'sent' || outcome === 'to-confirm') report.sent += 1
    if (outcome === 'to-confirm') report.toConfirm += 1
    if (outcome === 'refused') report.refused += 1
  }
  return report
}

/** Between two tries while Capi stays in front: longer each time. */
export const RETRY_MS = [15_000, 30_000, 60_000, 120_000, 300_000]

/** What to correct in a refused entry, short enough for a 320px row. */
export function refusalText({ message }: Refusal): string {
  if (message?.includes('categoryId')) return 'Catégorie ?'
  if (message?.includes('capped')) return 'Plafond ?'
  if (message?.includes('account')) return 'Compte ?'
  if (message?.includes('future')) return 'Date ?'
  return 'À corriger'
}

/** A waiting entry as its row shows it: in no total. */
export function pendingLine(
  { fields, refusal }: Pick<PendingEntry, 'fields' | 'refusal'>,
  categoryName: string | undefined,
  today: string = currentDay(),
) {
  return {
    name: fields.label ?? categoryName ?? 'Opération',
    /** Its day, or what to correct once refused. */
    under: refusal
      ? refusalText(refusal)
      : formatShortDay(fields.bookingDate, today.slice(0, 4)),
    refused: refusal !== null,
    signedCents:
      fields.direction === 'in' ? fields.amountCents : -fields.amountCents,
  }
}

/** What the toast says once a run sent something. */
export const sentText = (sent: number): string =>
  `${plural(sent, 'opération')} ${sent > 1 ? 'envoyées' : 'envoyée'}`

/** And once the API refused some: they wait for the user. */
export const refusedText = (refused: number): string =>
  `${plural(refused, 'opération')} à corriger avant l’envoi`

/** An addition as the panel sends it, of which an entry keeps the fields. */
export interface KeepableAdd {
  amountCents: number
  kind: EntryKind
  direction: MoneyDirection
  /** Empty or null: none. */
  categoryId: string | null
  date: string
  label: string
  accountId: string
  isOneOff: boolean
  note: string
  transferTo: unknown
  paidBy: unknown
  share: unknown
}

/**
 * What only works with a connection, in words: it takes several API calls.
 * Null for an expense or income of the owner's own, which can wait.
 */
export function needsConnection(
  add: Pick<KeepableAdd, 'transferTo' | 'paidBy' | 'share'>,
  hasReceipt: boolean,
): string | null {
  if (add.transferTo) return 'Un virement'
  if (add.paidBy || add.share) return 'Le partage'
  if (hasReceipt) return 'Le justificatif'
  return null
}

export function pendingFieldsOf(add: KeepableAdd): PendingFields {
  return {
    amountCents: add.amountCents,
    kind: add.kind,
    direction: add.direction,
    categoryId: add.categoryId || null,
    bookingDate: add.date,
    label: add.label.trim() || null,
    accountId: add.accountId,
    isOneOff: add.isOneOff,
    note: add.note.trim() || null,
  }
}

/** Asked before signing out while entries wait: they would be lost. */
export function leavingQuestion(waiting: number) {
  return {
    title: `${plural(waiting, 'opération')} en attente`,
    about:
      'Pas encore dans Capi : se déconnecter les supprime de ce téléphone.',
    action: 'Supprimer et se déconnecter',
  }
}
