import type { AccountType, CategoryIcon } from '#/api/types.gen'
import type * as Kept from '@capi/shared/offline-figures'
import { clearLists, readLists, writeLists } from './store'

export { addListsOf } from '@capi/shared/offline-figures'

/**
 * What adding an expense shows, kept encrypted on the phone so it opens
 * without a connection (#1294): names, icons and colours only. The figures
 * beside them are what Capi shows opened without one (#1295, `figures.ts`).
 */
export type AddLists = Kept.AddLists<CategoryIcon, AccountType>

export function saveAddLists(userId: string, lists: AddLists) {
  return writeLists(userId, lists)
}

/** The last user's lists; undefined when signed out or never opened. */
export function savedAddLists() {
  return readLists<AddLists>()
}

/** On the sign-in page: without a session, nothing opens offline. */
export function forgetAddLists() {
  return clearLists()
}
