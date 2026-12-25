import type { AccountType, CategoryIcon } from '#/api/types.gen'
import type { AddLists } from '@capi/shared/offline-figures'
import { keepOfflineUser } from '../device'
import { createQueue } from './queue'
import { createStore } from './store'
import { createVault } from './vault'

/** This phone's store and queue (#1353). */
const store = createStore(createVault())
export const queue = createQueue(store)

/** What adding offers and what Capi shows without a network, as kept. */
export type KeptLists = AddLists<CategoryIcon, AccountType>

/**
 * Keeps the last user's names and figures, and notes whose they are where
 * the first screen can read it at once.
 */
export async function saveKept(userId: string, lists: KeptLists) {
  await store.writeKept(userId, lists)
  keepOfflineUser(userId)
}

/** The kept lists of `userId`; null when there are none, or another user's. */
export async function readKept(userId: string): Promise<KeptLists | null> {
  const kept = await store.readKept<KeptLists>().catch(() => null)
  return kept?.userId === userId ? kept.value : null
}

/** The session is over: nothing opens without a network any more. */
export function forgetKept() {
  keepOfflineUser(null)
  void store.clearKept().catch(() => undefined)
}

/** Signed out: the entries that wait go too. */
export async function wipeOffline() {
  forgetKept()
  await queue.wipe().catch(() => undefined)
  queue.setOwner(null)
}
