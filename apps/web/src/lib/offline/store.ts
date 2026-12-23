/**
 * The phone's own store of what waits to be sent (#1294): one IndexedDB
 * database, apart from the service worker's caches. Each user has an AES-GCM
 * key the page can use but never read (`extractable: false`), and every entry
 * is encrypted with it, bound to its user and its own key. In clear: ids and a
 * version number only.
 */

const DB_NAME = 'capi-offline'
const DB_VERSION = 2
const KEYS = 'keys'
const ENTRIES = 'entries'
/** What adding shows without a connection (#1294), one row per user. */
const LISTS = 'lists'
const STORES = [KEYS, ENTRIES, LISTS]
const BY_USER = 'by-user'
const IV_BYTES = 12

interface StoredKey {
  userId: string
  key: CryptoKey
}

interface StoredEntry {
  /** The entry's own key, which the API counts once. */
  id: string
  userId: string
  /** Grows with every write, so two tabs never overwrite each other. */
  version: number
  iv: Uint8Array<ArrayBuffer>
  data: ArrayBuffer
}

export interface Versioned<T> {
  id: string
  version: number
  value: T
}

let opened: Promise<IDBDatabase> | undefined

function openDatabase(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = ({ oldVersion }) => {
      if (oldVersion < 1) {
        request.result.createObjectStore(KEYS, { keyPath: 'userId' })
        request.result
          .createObjectStore(ENTRIES, { keyPath: 'id' })
          .createIndex(BY_USER, 'userId')
      }
      if (oldVersion < 2) {
        request.result.createObjectStore(LISTS, { keyPath: 'userId' })
      }
    }
    request.onsuccess = () => {
      const db = request.result
      // Safari closes the database of an app left in the background.
      db.onclose = () => (opened = undefined)
      db.onversionchange = () => {
        db.close()
        opened = undefined
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error ?? new Error('indexedDB'))
  }).catch((error: unknown) => {
    opened = undefined
    throw error
  })
  return opened
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('indexedDB'))
  })
}

/** Runs `work` in one transaction and waits until it is on the disk. */
async function write<T>(work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await openDatabase()
  const tx = db.transaction(STORES, 'readwrite')
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error ?? new Error('indexedDB'))
  })
  const [value] = await Promise.all([work(tx), done])
  return value
}

async function readKey(userId: string): Promise<CryptoKey | undefined> {
  const db = await openDatabase()
  const stored = await result<StoredKey | undefined>(
    db.transaction(KEYS).objectStore(KEYS).get(userId),
  )
  return stored?.key
}

/** The user's key, made on their first entry. */
async function ensureKey(userId: string): Promise<CryptoKey> {
  const existing = await readKey(userId)
  if (existing) return existing
  const made = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  return write(async (tx) => {
    const store = tx.objectStore(KEYS)
    // Another tab may have made it meanwhile: its key wins.
    const other = await result<StoredKey | undefined>(store.get(userId))
    if (other) return other.key
    store.put({ userId, key: made } satisfies StoredKey)
    return made
  })
}

/** Binds a value to its user and entry: it opens nowhere else. */
function boundTo(userId: string, id: string) {
  return new TextEncoder().encode(`${userId}:${id}`)
}

async function seal(
  key: CryptoKey,
  { userId, id, version }: Pick<StoredEntry, 'userId' | 'id' | 'version'>,
  value: unknown,
): Promise<StoredEntry> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: boundTo(userId, id) },
    key,
    new TextEncoder().encode(JSON.stringify(value)),
  )
  return { id, userId, version, iv, data }
}

async function unseal<T>(
  key: CryptoKey,
  { id, userId, version, iv, data }: StoredEntry,
): Promise<Versioned<T>> {
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: boundTo(userId, id) },
    key,
    data,
  )
  return {
    id,
    version,
    value: JSON.parse(new TextDecoder().decode(clear)) as T,
  }
}

/** Every entry of `userId`, never another user's. */
export async function readAll<T>(userId: string): Promise<Versioned<T>[]> {
  const key = await readKey(userId)
  if (!key) return []
  const db = await openDatabase()
  const stored = await result<StoredEntry[]>(
    db.transaction(ENTRIES).objectStore(ENTRIES).index(BY_USER).getAll(userId),
  )
  return Promise.all(stored.map((entry) => unseal<T>(key, entry)))
}

export async function insert(userId: string, id: string, value: unknown) {
  const key = await ensureKey(userId)
  const entry = await seal(key, { userId, id, version: 1 }, value)
  await write(async (tx) => {
    await result(tx.objectStore(ENTRIES).add(entry))
  })
}

async function readOne(userId: string, id: string) {
  const db = await openDatabase()
  const stored = await result<StoredEntry | undefined>(
    db.transaction(ENTRIES).objectStore(ENTRIES).get(id),
  )
  return stored?.userId === userId ? stored : undefined
}

/**
 * Changes one entry, starting again when another tab wrote it meanwhile;
 * undefined when it is gone.
 */
export async function change<T>(
  userId: string,
  id: string,
  next: (value: T) => T,
): Promise<Versioned<T> | undefined> {
  const key = await readKey(userId)
  if (!key) return undefined
  for (;;) {
    const stored = await readOne(userId, id)
    if (!stored) return undefined
    const { value } = await unseal<T>(key, stored)
    const changed = next(value)
    const version = stored.version + 1
    const entry = await seal(key, { userId, id, version }, changed)
    const written = await write(async (tx) => {
      const store = tx.objectStore(ENTRIES)
      const now = await result<StoredEntry | undefined>(store.get(id))
      if (now?.version !== stored.version) return false
      store.put(entry)
      return true
    })
    if (written) return { id, version, value: changed }
  }
}

/** Removes the entry unless it changed since `version`. */
export function removeUnchanged(id: string, version: number): Promise<boolean> {
  return write(async (tx) => {
    const store = tx.objectStore(ENTRIES)
    const now = await result<StoredEntry | undefined>(store.get(id))
    if (now && now.version !== version) return false
    store.delete(id)
    return true
  })
}

/** Forgets the user on this phone: their entries, lists and key. */
export function wipe(userId: string): Promise<void> {
  return write(async (tx) => {
    const store = tx.objectStore(ENTRIES)
    const ids = await result(store.index(BY_USER).getAllKeys(userId))
    for (const id of ids) store.delete(id)
    tx.objectStore(LISTS).delete(userId)
    tx.objectStore(KEYS).delete(userId)
  })
}

/** Binds the lists to their user, apart from any entry. */
const LISTS_ID = 'lists'

/** Keeps the lists of `userId`, the last user to open Capi: only theirs. */
export async function writeLists(userId: string, value: unknown) {
  const key = await ensureKey(userId)
  const lists = await seal(key, { userId, id: LISTS_ID, version: 1 }, value)
  await write(async (tx) => {
    const store = tx.objectStore(LISTS)
    await result(store.clear())
    store.put(lists)
  })
}

/** The lists kept and whose they are; undefined when there are none. */
export async function readLists<T>() {
  const db = await openDatabase()
  const all = await result<StoredEntry[]>(
    db.transaction(LISTS).objectStore(LISTS).getAll(),
  )
  const stored = all.at(0)
  const key = stored && (await readKey(stored.userId))
  if (!key) return undefined
  const { value } = await unseal<T>(key, stored)
  return { userId: stored.userId, value }
}

/** Nobody is signed in any more: adding offline closes, entries stay. */
export function clearLists(): Promise<void> {
  return write(async (tx) => {
    await result(tx.objectStore(LISTS).clear())
  })
}
