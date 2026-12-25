import { queryOptions } from '@tanstack/react-query'
import {
  contactChargesControllerCreate,
  contactsControllerList,
  documentsControllerFile,
  owedLinksControllerReplaceShares,
  receivablesControllerCreateDebt,
  receivablesControllerRemove,
  transactionsControllerList,
  transactionsControllerManualSuggestions,
  transactionsControllerUpdate,
  transactionsControllerUpdateManual,
} from '#/api'
import type {
  CreateContactChargeDto,
  CreateDebtDto,
  FileDocumentBodyDto,
  ReplaceSharesDto,
} from '#/api/types.gen'
import type { EntryKind } from '@capi/shared/manual-entry'
import type { Receipt } from './receipt'

/** What a call answers: the client throws an `ApiError` on anything else. */
const dataOf = async <T>(call: Promise<{ data: T }>): Promise<T> =>
  (await call).data

/** The usual labels and the most used categories of a kind. */
export const suggestionsQuery = (kind: EntryKind) =>
  queryOptions({
    queryKey: ['suggestions', kind],
    queryFn: () =>
      dataOf(
        transactionsControllerManualSuggestions<true>({ query: { kind } }),
      ),
  })

/** The people an expense is shared with, or who paid it. */
export const contactsQuery = queryOptions({
  queryKey: ['owed', 'contacts'],
  queryFn: () => dataOf(contactsControllerList<true>()),
})

/**
 * What the meal-voucher card already paid on one day, in cents (#298): what
 * its 25 € daily cap counts.
 */
export const voucherDayQuery = (accountId: string, day: string) =>
  queryOptions({
    queryKey: ['accounts', 'voucher-day', accountId, day],
    queryFn: async () => {
      const { items } = await dataOf(
        transactionsControllerList<true>({
          query: { accountId, from: day, to: day, kind: 'expense', limit: 100 },
        }),
      )
      return items.reduce(
        (paid, item) => paid + Math.max(-item.amountCents, 0),
        0,
      )
    },
    staleTime: 0,
  })

/** A transfer names the owner's other account (#296). */
export const linkCounterpart = (id: string, counterpartAccountId: string) =>
  dataOf(
    transactionsControllerUpdate<true>({
      path: { id },
      body: { counterpartAccountId },
    }),
  )

export const markOneOff = (id: string) =>
  dataOf(
    transactionsControllerUpdateManual<true>({
      path: { id },
      body: { isOneOff: true },
    }),
  )

/** Who owes the owner what on an expense; an empty list stops sharing it. */
export const replaceShares = (id: string, body: ReplaceSharesDto) =>
  dataOf(owedLinksControllerReplaceShares<true>({ path: { id }, body }))

/** « Quelqu’un a payé pour moi », once: the debt's own transaction. */
export const createDebt = (body: CreateDebtDto) =>
  dataOf(receivablesControllerCreateDebt<true>({ body }))

/** The same every month (#1027): Capi writes each debt on its day. */
export const createContactCharge = (body: CreateContactChargeDto) =>
  dataOf(contactChargesControllerCreate<true>({ body }))

export const removeReceivable = (id: string) =>
  receivablesControllerRemove<true>({ path: { id } })

/**
 * Files a document in the vault (#789). React Native sends a file by its
 * address on the phone, which the generated serializer would write as text:
 * the form is built here.
 */
export const fileInVault = (
  receipt: Receipt,
  fields: Omit<FileDocumentBodyDto, 'file'>,
) =>
  dataOf(
    documentsControllerFile<true>({
      body: {
        ...fields,
        file: (receipt.file ?? {
          uri: receipt.uri,
          name: receipt.name,
          type: receipt.type,
        }) as Blob,
      },
      bodySerializer: (body: unknown) => {
        const form = new FormData()
        const parts = Object.entries(body as Record<string, string | Blob>)
        for (const [name, value] of parts) form.append(name, value)
        return form
      },
    }),
  )

/** A receipt, on its operation (#889). */
export const fileReceipt = (
  receipt: Receipt,
  title: string,
  transactionId: string,
) =>
  fileInVault(receipt, {
    kind: 'receipt',
    title: title.slice(0, 120) || 'Justificatif',
    transactionId,
  })
