import { sendLeftovers } from '@capi/shared/offline-leftovers'
import type {
  Leftover,
  LeftoverApi,
  LeftoverReport,
} from '@capi/shared/offline-leftovers'
import {
  authControllerMe,
  captureControllerSendOffline,
  transactionsControllerRemoveManual,
  transactionsControllerUpdateManual,
} from '#/api'
import { ApiRequestError, unwrap } from '#/lib/queries'

/**
 * What an older Capi kept in this browser to work without a network (#1294,
 * #1295), read one last time (#1624): the entries still to send, then the
 * whole database is deleted. Gone in the release after (#1625).
 */

const DB_NAME = 'capi-offline'
/** Per user, a key the page can use but never read. */
const KEYS = 'keys'
/** Each entry encrypted, bound to its user and its id. */
const ENTRIES = 'entries'
/** The names and figures shown without a network. */
const LISTS = 'lists'
const LOCK = 'capi-offline-send'

interface StoredEntry {
  id: string
  userId: string
  iv: BufferSource
  data: BufferSource
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('indexedDB'))
  })
}

/** The old database; null when this browser has none, and none is made. */
function openOld(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME)
    request.onupgradeneeded = () => request.transaction?.abort()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
  })
}

async function readEntries(
  db: IDBDatabase,
  userId: string,
): Promise<Leftover[]> {
  const tx = db.transaction([KEYS, ENTRIES])
  const [own, stored] = await Promise.all([
    result<{ key: CryptoKey } | undefined>(tx.objectStore(KEYS).get(userId)),
    result<StoredEntry[]>(tx.objectStore(ENTRIES).getAll()),
  ])
  if (!own) return []
  return Promise.all(
    stored
      .filter((entry) => entry.userId === userId)
      .map(async ({ id, iv, data }) => {
        const clear = await crypto.subtle.decrypt(
          {
            name: 'AES-GCM',
            iv,
            additionalData: new TextEncoder().encode(`${userId}:${id}`),
          },
          own.key,
          data,
        )
        const value = JSON.parse(new TextDecoder().decode(clear)) as Leftover
        return { ...value, id }
      }),
  )
}

/**
 * Erases the entries `done`, and the figures. The database goes with the
 * last entry: another user's waits for them to sign in.
 */
async function erase(db: IDBDatabase, done: readonly string[]) {
  const tx = db.transaction([ENTRIES, LISTS], 'readwrite')
  tx.objectStore(LISTS).clear()
  const entries = tx.objectStore(ENTRIES)
  for (const id of done) entries.delete(id)
  const left = await result(entries.count())
  db.close()
  if (left === 0) await result(indexedDB.deleteDatabase(DB_NAME))
}

/** Runs `work` on the old database; null when there is none. */
async function withOld<T>(work: (db: IDBDatabase) => Promise<T>) {
  if (typeof indexedDB === 'undefined') return null
  const db = await openOld()
  if (!db) return null
  // Another tab deletes it: this one must not hold it back.
  db.onversionchange = () => db.close()
  try {
    return await work(db)
  } finally {
    db.close()
  }
}

/** Erases the entries `done` and every figure kept, on this device. */
export const eraseLeftovers = (done: readonly string[] = []) =>
  withOld((db) => erase(db, done))

const api: LeftoverApi = {
  me: async () => (await unwrap(authControllerMe({ throwOnError: false }))).id,
  send: ({ id, fields }) =>
    unwrap(
      captureControllerSendOffline({
        body: { ...fields, key: id },
        throwOnError: false,
      }),
    ),
  update: (id, body) =>
    unwrap(
      transactionsControllerUpdateManual({
        path: { id },
        body,
        throwOnError: false,
      }),
    ),
  remove: (id) =>
    unwrap(
      transactionsControllerRemoveManual({
        path: { id },
        throwOnError: false,
      }),
    ),
  statusOf: (error) => (error instanceof ApiRequestError ? error.status : null),
}

const run = (userId: string, through: LeftoverApi) =>
  withOld(async (db) => {
    const entries = await readEntries(db, userId)
    const report = await sendLeftovers(userId, entries, through)
    await erase(db, report.done)
    return report
  })

/**
 * Sends what `userId` noted without a network, then erases what was kept.
 * One run at a time across tabs. Null when there is nothing to say.
 */
export function flushLeftovers(
  userId: string,
  through: LeftoverApi = api,
): Promise<LeftoverReport | null> {
  if (!('locks' in navigator)) return run(userId, through)
  return navigator.locks.request(LOCK, { ifAvailable: true }, (lock) =>
    lock ? run(userId, through) : null,
  )
}
