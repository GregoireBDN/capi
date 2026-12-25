import type { PendingEntry, PendingValue } from '@capi/shared/offline-queue'

/**
 * What the phone keeps without a network (#1353), over its sealed files
 * (`vault.ts`): one file per user for the entries that wait, one for the
 * last user's names and figures. The app is the only one to write them, so
 * what was read stays in memory and every change is written in turn.
 */

/** Sealed texts by name; a text that cannot be read is null. */
export interface Vault {
  read: (name: string) => Promise<string | null>
  write: (name: string, json: string) => Promise<void>
  remove: (name: string) => Promise<void>
  names: () => string[]
}

interface Versioned {
  version: number
  value: PendingValue
}
type Entries = Record<string, Versioned | undefined>

/** The last user's names and figures, as `kept.ts` reads them. */
export interface KeptBox<T> {
  userId: string
  value: T
}

const KEPT = 'kept'
const queueFile = (userId: string) => `queue.${userId.replace(/[^\w-]/g, '_')}`

function parse<T>(json: string | null): T | null {
  if (!json) return null
  try {
    return JSON.parse(json) as T
  } catch {
    return null
  }
}

type InTurn = <T>(write: () => Promise<T>) => Promise<T>

/** One write at a time, in the order asked. */
function writer(): InTurn {
  let writing: Promise<unknown> = Promise.resolve()
  return (write) => {
    const next = writing.then(write, write)
    writing = next.catch(() => undefined)
    return next
  }
}

const entryOf = (id: string, own: Versioned): PendingEntry => ({
  ...own.value,
  id,
  version: own.version,
})

/** Each user's entries, read once then held. */
function createEntries(vault: Vault, inTurn: InTurn) {
  const queues = new Map<string, Promise<Entries>>()

  function entriesOf(userId: string): Promise<Entries> {
    let entries = queues.get(userId)
    if (!entries) {
      entries = vault
        .read(queueFile(userId))
        .then((json) => parse<Entries>(json) ?? {})
      queues.set(userId, entries)
    }
    return entries
  }

  /** Changes a user's entries and writes them; an empty file is removed. */
  function update<T>(userId: string, change: (entries: Entries) => T) {
    return inTurn(async () => {
      const entries = await entriesOf(userId)
      const before = JSON.stringify(entries)
      const result = change(entries)
      const after = JSON.stringify(entries)
      if (after === before) return result
      try {
        if (after === '{}') await vault.remove(queueFile(userId))
        else await vault.write(queueFile(userId), after)
      } catch (error) {
        // Not written: what the phone holds is what the file says.
        queues.delete(userId)
        throw error
      }
      return result
    })
  }

  return {
    read: (userId: string) => inTurn(() => entriesOf(userId)),
    update,
    /** Nothing of `userId` waits on this phone any more. */
    wipe: (userId: string): Promise<void> =>
      inTurn(async () => {
        queues.set(userId, Promise.resolve({}))
        await vault.remove(queueFile(userId))
      }),
  }
}

export function createStore(vault: Vault) {
  const inTurn = writer()
  const { read, update, wipe } = createEntries(vault, inTurn)

  return {
    /** Every entry of `userId`, in no order. */
    async readAll(userId: string): Promise<PendingEntry[]> {
      return Object.entries(await read(userId)).flatMap(([id, own]) =>
        own ? [entryOf(id, own)] : [],
      )
    },

    /** A new entry; one already there under `id` stays as it is. */
    insert(userId: string, id: string, value: PendingValue) {
      return update(userId, (entries) => {
        entries[id] ??= { version: 1, value }
      })
    },

    /** Null when the entry is gone. */
    change(
      userId: string,
      id: string,
      next: (value: PendingValue) => PendingValue,
    ): Promise<PendingEntry | null> {
      return update(userId, (entries) => {
        const own = entries[id]
        if (!own) return null
        const changed = { version: own.version + 1, value: next(own.value) }
        entries[id] = changed
        return entryOf(id, changed)
      })
    },

    /** Forgets an entry, unless it changed since `version`: then false. */
    removeUnchanged(
      userId: string,
      { id, version }: Pick<PendingEntry, 'id' | 'version'>,
    ): Promise<boolean> {
      return update(userId, (entries) => {
        const own = entries[id]
        if (!own) return true
        if (own.version !== version) return false
        delete entries[id]
        return true
      })
    },

    wipe,

    readKept<T>(): Promise<KeptBox<T> | null> {
      return inTurn(async () => parse<KeptBox<T>>(await vault.read(KEPT)))
    },

    writeKept(userId: string, value: unknown): Promise<void> {
      return inTurn(() => vault.write(KEPT, JSON.stringify({ userId, value })))
    },

    clearKept(): Promise<void> {
      return inTurn(() => vault.remove(KEPT))
    },
  }
}

export type Store = ReturnType<typeof createStore>
