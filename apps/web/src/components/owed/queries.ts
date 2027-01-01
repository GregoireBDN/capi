import { useModuleQuery } from '#/lib/modules'
import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  contactsControllerContactOwed,
  contactsControllerCreate,
  contactsControllerList,
  contactsControllerRemove,
  contactsControllerUpdate,
  linkedControllerAccept,
  linkedControllerAgree,
  linkedControllerAsk,
  linkedControllerDecline,
  linkedControllerAgreePending,
  linkedControllerAskRepayment,
  linkedControllerRepaymentRequest,
  linkedControllerDispute,
  linkedControllerDisputePending,
  linkedControllerExpenses,
  linkedControllerLinkPending,
  linkedControllerSetTitle,
  linkedControllerUnlink,
  owedControllerSummary,
  owedLinksControllerClearRecurringShare,
  owedLinksControllerReplaceShares,
  owedLinksControllerSetRecurringShare,
  recurringControllerUpdate,
  receivablesControllerCreateDebt,
  receivablesControllerFindOne,
  receivablesControllerForgive,
  receivablesControllerLink,
  receivablesControllerOptions,
  transferOptionsControllerOptions,
  receivablesControllerRemove,
  receivablesControllerSuggestions,
  receivablesControllerUnforgive,
  receivablesControllerUnlink,
} from '#/api'
import type {
  CreateContactDto,
  CreateDebtDto,
  LinkRepaymentDto,
  ReplaceSharesDto,
  SetRecurringShareDto,
  UpdateContactDto,
} from '#/api/types.gen'
import { ApiRequestError, unwrap } from '#/lib/queries'

/**
 * Money owed between the owner and the people around him (#359): the
 * « Remboursements » lists, contacts, shares, repayments and debts.
 */

export const UNDO_TOAST_MS = 8_000

export const owedKeys = {
  all: ['owed'] as const,
  summary: ['owed', 'summary'] as const,
  contacts: ['owed', 'contacts'] as const,
  contact: (id: string) => ['owed', 'contact', id] as const,
  categories: ['owed', 'categories'] as const,
  options: (transactionId: string, contactId: string | null) =>
    ['owed', 'options', transactionId, contactId] as const,
  suggestions: ['owed', 'suggestions'] as const,
}

export const owedSummaryQuery = queryOptions({
  queryKey: owedKeys.summary,
  queryFn: () => unwrap(owedControllerSummary({ throwOnError: false })),
})

/** The people a new item can be shared with: none while off (#982). */
export function useShareContacts(enabled: boolean) {
  return useModuleQuery('shared-expenses', { ...contactsQuery(), enabled })
}

export function contactsQuery(archived = false) {
  return queryOptions({
    queryKey: [...owedKeys.contacts, archived],
    queryFn: () =>
      unwrap(
        contactsControllerList({
          query: archived ? { archived: true } : {},
          throwOnError: false,
        }),
      ),
  })
}

export function contactOwedQuery(id: string) {
  return queryOptions({
    queryKey: owedKeys.contact(id),
    queryFn: () =>
      unwrap(
        contactsControllerContactOwed({ path: { id }, throwOnError: false }),
      ),
  })
}

export function repaymentOptionsQuery(
  transactionId: string,
  contactId: string | null,
) {
  return queryOptions({
    queryKey: owedKeys.options(transactionId, contactId),
    queryFn: () =>
      unwrap(
        receivablesControllerOptions({
          query: {
            transactionId,
            ...(contactId ? { contactId } : {}),
          },
          throwOnError: false,
        }),
      ),
  })
}

/** The same for a statement's line not added yet, by its amount (#1833). */
export const transferOptionsQuery = (
  amountCents: number,
  contactId: string | null,
) =>
  queryOptions({
    queryKey: owedKeys.options(`amount:${amountCents}`, contactId),
    queryFn: () =>
      unwrap(
        transferOptionsControllerOptions({
          query: { amountCents, ...(contactId ? { contactId } : {}) },
          throwOnError: false,
        }),
      ),
  })

export const repaymentSuggestionsQuery = queryOptions({
  queryKey: owedKeys.suggestions,
  queryFn: () =>
    unwrap(receivablesControllerSuggestions({ throwOnError: false })),
})

export const replaceShares = (id: string, body: ReplaceSharesDto) =>
  unwrap(
    owedLinksControllerReplaceShares({
      path: { id },
      body,
      throwOnError: false,
    }),
  )
export const createDebt = (body: CreateDebtDto) =>
  unwrap(receivablesControllerCreateDebt({ body, throwOnError: false }))
export const linkRepayment = (body: LinkRepaymentDto) =>
  unwrap(receivablesControllerLink({ body, throwOnError: false }))
export const unlinkPayment = (id: string) =>
  unwrap(receivablesControllerUnlink({ path: { id }, throwOnError: false }))
/** Lets go `amountCents` of what is left, everything left when omitted (#437). */
export const forgiveReceivable = (
  id: string,
  { amountCents, note }: { amountCents?: number; note?: string | null } = {},
) =>
  unwrap(
    receivablesControllerForgive({
      path: { id },
      body: {
        ...(amountCents !== undefined ? { amountCents } : {}),
        note: note ?? null,
      },
      throwOnError: false,
    }),
  )
export const unforgiveReceivable = (id: string) =>
  unwrap(receivablesControllerUnforgive({ path: { id }, throwOnError: false }))
export const findReceivable = (id: string) =>
  unwrap(receivablesControllerFindOne({ path: { id }, throwOnError: false }))
export const removeReceivable = (id: string) =>
  unwrap(receivablesControllerRemove({ path: { id }, throwOnError: false }))
export const createContact = (body: CreateContactDto) =>
  unwrap(contactsControllerCreate({ body, throwOnError: false }))
export const updateContact = (id: string, body: UpdateContactDto) =>
  unwrap(contactsControllerUpdate({ path: { id }, body, throwOnError: false }))
export const removeContact = (id: string) =>
  unwrap(contactsControllerRemove({ path: { id }, throwOnError: false }))
export const setRecurringShare = (id: string, body: SetRecurringShareDto) =>
  unwrap(
    owedLinksControllerSetRecurringShare({
      path: { id },
      body,
      throwOnError: false,
    }),
  )
/** « Juste pour moi » (#1879): not even its category shares its charges. */
export const keepRecurringForMe = (id: string, justForMe: boolean) =>
  unwrap(
    recurringControllerUpdate({
      path: { id },
      body: { justForMe },
      throwOnError: false,
    }),
  )
export const clearRecurringShare = (id: string) =>
  unwrap(
    owedLinksControllerClearRecurringShare({
      path: { id },
      throwOnError: false,
    }),
  )

// --- A contact linked to a Capi user (#561) --------------------------------

/** Asks the Capi user with `email` to link this contact. */
export const askLink = (contactId: string, email: string) =>
  unwrap(
    linkedControllerAsk({
      path: { id: contactId },
      body: { email },
      throwOnError: false,
    }),
  )
/** Cancels a request, or unlinks, by the owner's own contact. */
export const unlinkContact = (contactId: string) =>
  unwrap(
    linkedControllerUnlink({ path: { id: contactId }, throwOnError: false }),
  )
/** Accepts a request, naming an existing contact or a new one. */
export const acceptLink = (
  linkId: string,
  contact: { contactId: string } | { contactName: string },
) =>
  unwrap(
    linkedControllerAccept({
      body: { linkId, ...contact },
      throwOnError: false,
    }),
  )
export const declineLink = (linkId: string) =>
  unwrap(linkedControllerDecline({ body: { linkId }, throwOnError: false }))
/** « D’accord » on what the other noted. */
export const agreeClaim = (id: string) =>
  unwrap(linkedControllerAgree({ path: { id }, throwOnError: false }))
/** « Contester », with a word for the other. */
export const disputeClaim = (id: string, note: string) =>
  unwrap(
    linkedControllerDispute({
      path: { id },
      body: { note },
      throwOnError: false,
    }),
  )
/**
 * What a linked person noted as owed to the owner (#705): his expenses it
 * may be on, likeliest first.
 */
export const claimExpensesQuery = (claimId: string) =>
  queryOptions({
    queryKey: [...owedKeys.all, 'claim-expenses', claimId] as const,
    queryFn: () =>
      unwrap(
        linkedControllerExpenses({
          query: { claimId },
          throwOnError: false,
        }),
      ),
  })
/** « D’accord » with one of his expenses: it becomes a share of it. */
export const linkPendingClaim = (claimId: string, transactionId: string) =>
  unwrap(
    linkedControllerLinkPending({
      body: { claimId, transactionId },
      throwOnError: false,
    }),
  )
/** « D’accord » before any expense of his is found. */
export const agreePendingClaim = (claimId: string) =>
  unwrap(
    linkedControllerAgreePending({ body: { claimId }, throwOnError: false }),
  )
/** « Contester » before linking it. */
export const disputePendingClaim = (claimId: string, note: string) =>
  unwrap(
    linkedControllerDisputePending({
      body: { claimId, note },
      throwOnError: false,
    }),
  )
/** The title the other reads for one of the owner's shares. */
export const setSharedTitle = (id: string, title: string) =>
  unwrap(
    linkedControllerSetTitle({
      path: { id },
      body: { title },
      throwOnError: false,
    }),
  )

/**
 * Everything money owed touches: the lists, the transactions (their owner's
 * part and flags), the statistics that read it and the forecast.
 */
export function afterOwedChanged(queryClient: QueryClient) {
  return Promise.all(
    [
      owedKeys.all,
      ['transactions'],
      ['budgets'],
      ['forecast'],
      ['spending'],
      ['dashboard'],
      ['recurring'],
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  )
}

/** What the API says (in English) in a refusal, and what the toast says. */
const REFUSALS: readonly (readonly [string, string])[] = [
  ['exceed the expense', 'Les parts dépassent la dépense'],
  ['exceeds the transfer', 'C’est plus que le virement'],
  ['exceeds what is left', 'C’est plus que ce qui reste dû'],
  [
    'repaid or let go cannot be removed',
    'Cette part est déjà réglée : déliez-la d’abord',
  ],
  ['less than what was repaid', 'Montant trop bas, déjà remboursé'],
  ['partCents cannot exceed billCents', 'Votre part dépasse l’addition'],
  ['already has this name', 'Un contact porte déjà ce nom'],
  ['has a history', 'Ce contact a servi : archivez-le plutôt'],
  [
    'noted by a linked person cannot be removed',
    'Notée par l’autre personne : contestez-la',
  ],
  ['Only the person a shared claim is owed to', 'Seul l’autre peut le faire'],
  ['comes from the other person', 'Seul l’autre peut le faire'],
  ['already linked', 'Ce contact est déjà relié'],
  ['archived contact cannot be linked', 'Ce contact est archivé'],
  ['linked to someone else', 'C’est votre propre adresse'],
  ['Link request not found', 'Cette demande n’existe plus'],
  ['The parts exceed the whole', 'Les parts dépassent 100\u00a0%'],
  [
    'parts of a shared category exceed',
    'Une catégorie partagée à plusieurs dépasserait 100\u00a0%',
  ],
  ['already fills a fuel pot', 'Déjà partagée avec les pleins'],
  ['Already let go', 'Déjà abandonné'],
  ['Already repaid', 'Déjà remboursé'],
]

/** French message for a failed request (the API's are English). */
export function owedErrorMessage(error: unknown): string {
  if (!(error instanceof ApiRequestError)) {
    return 'Pas enregistré, réessayez'
  }
  if (error.status === null) return 'Pas de connexion, réessayez'
  const message = error.apiMessage ?? ''
  const refusal = REFUSALS.find(([said]) => message.includes(said))
  if (refusal) return refusal[1]
  if (error.status === 403) return 'Reconnectez-vous d’abord'
  return 'Pas enregistré, réessayez'
}

// --- « Demander » (#580) ---------------------------------------------------

/** What « Demander » would ask a linked person, and when it may. */
export const repaymentRequestQuery = (contactId: string) =>
  queryOptions({
    queryKey: [...owedKeys.contact(contactId), 'repayment-request'] as const,
    queryFn: () =>
      unwrap(
        linkedControllerRepaymentRequest({
          path: { id: contactId },
          throwOnError: false,
        }),
      ),
  })
/** Sends the request: they get a notification, by email or on the phone. */
export const askRepayment = (contactId: string) =>
  unwrap(
    linkedControllerAskRepayment({
      path: { id: contactId },
      throwOnError: false,
    }),
  )
