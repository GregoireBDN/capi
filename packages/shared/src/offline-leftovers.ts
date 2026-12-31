import type { Question } from './questions'
import type { EntryKind, MoneyDirection } from './manual-entry'
import { formatCents } from './money'
import { formatShortDay } from './period'
import { plural } from './plural'

/**
 * Capi used to keep on the phone the expenses noted without a network
 * (#1294, #1353). It no longer does (#1624): what still waits there is sent
 * the next time Capi opens, then everything it kept is erased. This file and
 * the two that read each app's old store go in the release after (#1625).
 */
export interface Leftover {
  /** Its key: the API writes one row per key, however often it is sent. */
  id: string
  fields: {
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
  addedAt: number
  /** How many times the user changed it. */
  edits: number
  /** `edits` when it was first sent, null if it never left the phone. */
  sentAt: number | null
  /** Removed by the user, but the server may hold it: to delete there. */
  removed: boolean
}

export interface LeftoverApi {
  /** Id of the signed-in user, null when the session is over. */
  me: () => Promise<string | null>
  send: (entry: Leftover) => Promise<{ id: string; created: boolean }>
  update: (id: string, fields: Leftover['fields']) => Promise<unknown>
  remove: (id: string) => Promise<unknown>
  /** The status of a failed call; null when no answer came at all. */
  statusOf: (error: unknown) => number | null
}

const NOT_FOUND = 404
const SERVER_ERROR = 500
/**
 * Answers that say nothing of the entry: signed out, locked, too many, an app
 * too old, a server that restarts.
 */
const NOT_NOW = [401, 403, 408, 423, 426, 429, 502, 503, 504]

async function deliver(api: LeftoverApi, entry: Leftover) {
  const answer = await api.send(entry)
  const goneIsFine = (error: unknown) => {
    if (api.statusOf(error) !== NOT_FOUND) throw error
  }
  if (entry.removed) await api.remove(answer.id).catch(goneIsFine)
  // An earlier send had arrived, before the user corrected the entry.
  else if (!answer.created && entry.edits !== entry.sentAt)
    await api.update(answer.id, entry.fields).catch(goneIsFine)
}

export interface LeftoverReport {
  /** Off the phone: in Capi, or removed by the user. */
  done: string[]
  /** How many are now in Capi. */
  added: number
  /** What Capi refused, to tell the user before it goes. */
  refused: Leftover[]
}

/**
 * Sends what `userId` has waiting, oldest first. It stops at the first answer
 * that says nothing of the entry: the rest goes at the next opening.
 */
export async function sendLeftovers(
  userId: string,
  entries: readonly Leftover[],
  api: LeftoverApi,
): Promise<LeftoverReport> {
  const report: LeftoverReport = { done: [], added: 0, refused: [] }
  if (entries.length === 0) return report
  // Another user may have signed in meanwhile: never into their account.
  const me = await api.me().catch(() => null)
  if (me !== userId) return report
  for (const entry of [...entries].sort((a, b) => a.addedAt - b.addedAt)) {
    try {
      await deliver(api, entry)
      report.done.push(entry.id)
      if (!entry.removed) report.added += 1
    } catch (error) {
      const status = api.statusOf(error)
      if (status === null || NOT_NOW.includes(status)) break
      // Only this one is in trouble: the next ones still go.
      if (status >= SERVER_ERROR) continue
      if (entry.removed) report.done.push(entry.id)
      else report.refused.push(entry)
    }
  }
  return report
}

export const addedText = (added: number): string =>
  `${plural(added, 'opération')} ${added > 1 ? 'notées' : 'notée'} sans réseau, ${added > 1 ? 'ajoutées' : 'ajoutée'}`

/** What Capi refused, in words: the user types it again. */
export const refusedWords = (refused: readonly Leftover[]) =>
  ({
    title: `${plural(refused.length, 'opération')} à ressaisir`,
    about: refused
      .map(({ fields }) =>
        [
          formatShortDay(fields.bookingDate),
          formatCents(
            fields.direction === 'in'
              ? fields.amountCents
              : -fields.amountCents,
          ),
          // Last: a long one is cut, never the day nor the amount.
          fields.label,
        ]
          .filter(Boolean)
          .join(' · '),
      )
      .join('\n'),
    action: 'OK',
    cancel: 'Plus tard',
    act: 'do',
    subject: 'operation',
  }) satisfies Question
