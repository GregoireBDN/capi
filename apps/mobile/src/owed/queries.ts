import { queryOptions } from '@tanstack/react-query'
import {
  contactChargesControllerStop,
  contactPhotosControllerGet,
  contactPhotosControllerRemove,
  contactPhotosControllerSet,
  contactsControllerCreate,
  contactsControllerContactOwed,
  contactsControllerList,
  contactsControllerPayAhead,
  contactsControllerRemove,
  contactsControllerUpdate,
  linkedControllerAccept,
  linkedControllerAgree,
  linkedControllerAgreePending,
  linkedControllerAsk,
  linkedControllerAskRepayment,
  linkedControllerDecline,
  linkedControllerDispute,
  linkedControllerDisputePending,
  linkedControllerExpenses,
  linkedControllerLinkPending,
  linkedControllerRepaymentRequest,
  linkedControllerSetTitle,
  linkedControllerUnlink,
  receivablesControllerForgive,
  receivablesControllerLink,
  receivablesControllerLinkAdvance,
  receivablesControllerOptions,
  receivablesControllerSuggestions,
  transferOptionsControllerOptions,
  receivablesControllerUnforgive,
  receivablesControllerUnlink,
  receivablesControllerUnlinkAdvance,
  transactionsControllerList,
} from '#/api'
import type {
  CreateContactDto,
  LinkAdvanceDto,
  LinkRepaymentDto,
  UpdateContactDto,
} from '#/api/types.gen'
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

// --- One item (#359) ---------------------------------------------------------

/** The owner's transfers since `from`, newest first: what can repay an item. */
export const repaymentTransfersQuery = (from: string) =>
  queryOptions({
    queryKey: ['transactions', 'repayment-candidates', from],
    queryFn: async () =>
      (
        await dataOf(
          transactionsControllerList<true>({
            query: { from, limit: 100, sort: 'date_desc' },
          }),
        )
      ).items,
  })

/** Marks an item repaid, by a transfer or « Réglé autrement ». */
export const linkRepayment = (body: LinkRepaymentDto) =>
  dataOf(receivablesControllerLink<true>({ body }))

export const unlinkPayment = (id: string) =>
  receivablesControllerUnlink<true>({ path: { id } })

/** Lets go `amountCents` of what is left (#437). */
export const forgiveItem = (
  id: string,
  body: { amountCents: number; note: string | null },
) => receivablesControllerForgive<true>({ path: { id }, body })

export const reclaimItem = (id: string) =>
  receivablesControllerUnforgive<true>({ path: { id } })

// --- Shared with a linked person (#561, #705) --------------------------------

export const agreeClaim = (id: string) =>
  linkedControllerAgree<true>({ path: { id } })

export const disputeClaim = (id: string, note: string) =>
  linkedControllerDispute<true>({ path: { id }, body: { note } })

/** The title the other reads for one of the owner's shares. */
export const setSharedTitle = (id: string, title: string) =>
  linkedControllerSetTitle<true>({ path: { id }, body: { title } })

/** The owner's expenses a note of theirs may be on, likeliest first. */
export const claimExpensesQuery = (claimId: string) =>
  queryOptions({
    queryKey: ['owed', 'claim-expenses', claimId],
    queryFn: () =>
      dataOf(linkedControllerExpenses<true>({ query: { claimId } })),
  })

export const linkPendingClaim = (claimId: string, transactionId: string) =>
  linkedControllerLinkPending<true>({ body: { claimId, transactionId } })

export const agreePendingClaim = (claimId: string) =>
  linkedControllerAgreePending<true>({ body: { claimId } })

export const disputePendingClaim = (claimId: string, note: string) =>
  linkedControllerDisputePending<true>({ body: { claimId, note } })

// --- Charges paid ahead (#1038) ----------------------------------------------

export const linkAdvance = (body: LinkAdvanceDto) =>
  dataOf(receivablesControllerLinkAdvance<true>({ body }))

export const unlinkAdvance = (id: string) =>
  receivablesControllerUnlinkAdvance<true>({ path: { id } })

/** The transfers that look like a repayment (#359), or paid ahead (#1038). */
export const repaymentsFoundQuery = queryOptions({
  queryKey: ['owed', 'found'],
  queryFn: () => dataOf(receivablesControllerSuggestions<true>()),
  staleTime: 0,
})

/** What a transfer can repay (#359): the people, one person's lines, the ticks. */
export const repaymentOptionsQuery = (
  transactionId: string,
  contactId: string | null,
) =>
  queryOptions({
    queryKey: ['owed', 'options', transactionId, contactId],
    queryFn: () =>
      dataOf(
        receivablesControllerOptions<true>({
          query: { transactionId, ...(contactId ? { contactId } : {}) },
        }),
      ),
  })

/** The same for a transfer not in Capi yet: a statement's line (#1833). */
export const transferOptionsQuery = (
  amountCents: number,
  contactId: string | null,
) =>
  queryOptions({
    queryKey: ['owed', 'transfer-options', amountCents, contactId],
    queryFn: () =>
      dataOf(
        transferOptionsControllerOptions<true>({
          query: { amountCents, ...(contactId ? { contactId } : {}) },
        }),
      ),
  })

/** « Sam a Capi ? » (#561): asks the Capi user of this email to link. */
export const askLink = (contactId: string, email: string) =>
  dataOf(
    linkedControllerAsk<true>({ path: { id: contactId }, body: { email } }),
  )

/** Cancels a request, or unlinks, by the owner's own contact. */
export const unlinkContact = (contactId: string) =>
  dataOf(linkedControllerUnlink<true>({ path: { id: contactId } }))

/** Accepts a request, naming one of his contacts or a new one. */
export const acceptLink = (
  linkId: string,
  contact: { contactId: string } | { contactName: string },
) => dataOf(linkedControllerAccept<true>({ body: { linkId, ...contact } }))

export const declineLink = (linkId: string) =>
  dataOf(linkedControllerDecline<true>({ body: { linkId } }))

/** What a linked person can be asked for, and when he last asked (#580). */
export const repaymentRequestQuery = (contactId: string) =>
  queryOptions({
    queryKey: ['owed', 'contact', contactId, 'repayment-request'],
    queryFn: () =>
      dataOf(
        linkedControllerRepaymentRequest<true>({ path: { id: contactId } }),
      ),
  })

/** Sends the request: they get a notification, never an amount. */
export const askRepayment = (contactId: string) =>
  dataOf(linkedControllerAskRepayment<true>({ path: { id: contactId } }))

/** A contact's editor (#1245): its name, the words of its bank labels. */
export const createContact = (body: CreateContactDto) =>
  dataOf(contactsControllerCreate<true>({ body }))

export const updateContact = (id: string, body: UpdateContactDto) =>
  dataOf(contactsControllerUpdate<true>({ path: { id }, body }))

/** Only one never used; the API refuses the others in words. */
export const removeContact = (id: string) =>
  dataOf(contactsControllerRemove<true>({ path: { id } }))

/** Their photo (#1227), a small square JPEG as a `data:` address. */
export const setContactPhoto = (id: string, image: string) =>
  dataOf(contactPhotosControllerSet<true>({ path: { id }, body: { image } }))

export const removeContactPhoto = (id: string) =>
  dataOf(contactPhotosControllerRemove<true>({ path: { id } }))
