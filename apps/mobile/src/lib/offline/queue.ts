import {
  editedValue,
  keptValue,
  oldestFirst,
  removedValue,
  sentValue,
} from '@capi/shared/offline-queue'
import type {
  PendingEntry,
  PendingFields,
  QueueHold,
  Refusal,
} from '@capi/shared/offline-queue'
import type { Store } from './store'

/** The entry was sent while the user was correcting it. */
export class EntryGoneError extends Error {
  override name = 'EntryGoneError'
}

/**
 * The expenses and income noted while the server could not be reached
 * (#1353), of the user signed in on this phone. They leave it only once the
 * API answered (`@capi/shared/offline-queue`), and count in no total until
 * then. The web app's queue, on the phone's own store.
 */
export function createQueue(store: Store) {
  let owner: string | null = null
  const listeners = new Set<() => void>()
  const changed = () => listeners.forEach((run) => run())

  function requireOwner(): string {
    if (!owner) throw new Error('No signed-in user')
    return owner
  }

  /** Every entry of `userId`, the removed ones included, oldest first. */
  const read = async (userId: string) =>
    oldestFirst(await store.readAll(userId))

  return {
    /** Calls `listener` when an entry changes. */
    onChanged(listener: () => void): () => void {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },

    /** The signed-in user, whose entries this phone keeps and sends. */
    setOwner(userId: string | null) {
      owner = userId
      changed()
    },
    owner: () => owner,

    read,

    /** The entries shown: those the user did not remove. */
    async pending(userId: string): Promise<PendingEntry[]> {
      return (await read(userId)).filter((entry) => !entry.removed)
    },

    /**
     * Keeps an entry on this phone. `sent`: it was sent under `key` and no
     * answer came back.
     */
    async keep(key: string, fields: PendingFields, sent: boolean) {
      await store.insert(requireOwner(), key, keptValue(fields, sent))
      changed()
    },

    /** The user's correction of an entry: it is sent again. */
    async edit(id: string, fields: PendingFields) {
      const entry = await store.change(requireOwner(), id, (value) =>
        editedValue(value, fields),
      )
      changed()
      if (!entry) throw new EntryGoneError()
    },

    /**
     * Removes an entry. One that may have reached the server stays, hidden,
     * until it is deleted there too.
     */
    async remove(id: string) {
      const userId = requireOwner()
      const entry = await store.change(userId, id, removedValue)
      if (entry && entry.sentAt === null)
        await store.removeUnchanged(userId, entry)
      changed()
    },

    /** On signing out: nothing of the user stays on this phone. */
    async wipe() {
      if (!owner) return
      await store.wipe(owner)
      changed()
    },

    /** What a run needs of `userId`'s entries. */
    hold: (userId: string) => holdOf(store, userId, changed),
  }
}

function holdOf(store: Store, userId: string, changed: () => void): QueueHold {
  const patch = async (id: string, next: Parameters<Store['change']>[2]) => {
    const entry = await store.change(userId, id, next)
    changed()
    return entry
  }
  return {
    read: async () => oldestFirst(await store.readAll(userId)),
    markSent: (_, id) => patch(id, sentValue),
    markRefused: (_, id, refusal: Refusal) =>
      patch(id, (value) => ({ ...value, refusal })),
    drop: async (entry) => {
      const dropped = await store.removeUnchanged(userId, entry)
      changed()
      return dropped
    },
  }
}
