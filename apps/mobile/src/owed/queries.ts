import { queryOptions } from '@tanstack/react-query'
import {
  contactChargesControllerStop,
  contactPhotosControllerGet,
  contactsControllerContactOwed,
  contactsControllerList,
  contactsControllerPayAhead,
  contactsControllerUpdate,
} from '#/api'
import { dataOf, refreshAll } from '#/lib/queries'

/**
 * Money owed between the owner and the people around him (#359): a person's
 * page, their charges to come, their photo.
 */

/** Every contact, the archived ones too: who a name's photo belongs to. */
export const everyContactQuery = queryOptions({
  queryKey: ['owed', 'contacts', 'all'],
  queryFn: () =>
    dataOf(contactsControllerList<true>({ query: { archived: true } })),
  staleTime: 60_000,
})

export const contactOwedQuery = (id: string) =>
  queryOptions({
    queryKey: ['owed', 'contact', id],
    queryFn: () =>
      dataOf(contactsControllerContactOwed<true>({ path: { id } })),
  })

/** Their charges to pay ahead and their money in (#1178). */
export const payAheadQuery = (id: string) =>
  queryOptions({
    queryKey: ['owed', 'contact', id, 'pay-ahead'],
    queryFn: () => dataOf(contactsControllerPayAhead<true>({ path: { id } })),
  })

/**
 * A contact's photo (#1227), a `data:` address, by the day it last changed:
 * read once, never again until it changes.
 */
export const contactPhotoQuery = (contact: {
  id: string
  photoAt: string | null
}) =>
  queryOptions({
    queryKey: ['owed', 'photo', contact.id, contact.photoAt ?? ''],
    queryFn: async () =>
      (
        await dataOf(
          contactPhotosControllerGet<true>({ path: { id: contact.id } }),
        )
      ).image,
    enabled: contact.photoAt !== null,
    staleTime: Infinity,
    retry: false,
  })

/** « Régler d’avance » (#1070): their money in pays their charges to come. */
export async function setPayAhead(id: string, alwaysPayAhead: boolean) {
  await contactsControllerUpdate<true>({
    path: { id },
    body: { alwaysPayAhead },
  })
  await refreshAll()
}

/** Stops a charge they pay every month (#1027); what is noted stays. */
export async function stopContactCharge(id: string) {
  await contactChargesControllerStop<true>({ path: { id } })
  await refreshAll()
}
