import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { InfiniteData } from '@tanstack/react-query'
import { applyChanges } from '@capi/shared/transaction-changes'
import type { RowChanges } from '@capi/shared/transaction-changes'
import { restoreRequests } from '@capi/shared/transaction-selection'
import type { BulkChange } from '@capi/shared/transaction-selection'
import { splitParts } from '@capi/shared/transaction-split'
import type {
  TransactionFilters,
  TransactionSort,
} from '@capi/shared/transaction-search'
import {
  contactsControllerList,
  coverageControllerCoverage,
  envelopesControllerList,
  transactionEditControllerSave,
  transactionsControllerBulkUpdate,
  transactionsControllerList,
  transactionsControllerSplit,
  transactionsControllerSummary,
  transactionsControllerUpdate,
} from '#/api'
import type {
  CategoryDto,
  SaveTransactionEditDto,
  TransactionDto,
  TransactionListDto,
} from '#/api/types.gen'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

/** Rows read at a time: the list reads on as it scrolls. */
const PAGE = 50
const LISTS = ['transactions', 'list'] as const
type Lists = InfiniteData<TransactionListDto>

/** Which months hold something, and the one to open on (#coverage). */
export const coverageQuery = queryOptions({
  queryKey: ['coverage'],
  queryFn: () => dataOf(coverageControllerCoverage<true>()),
})

/** Read again each time it shows: an import or the web app changes it. */
export const operationsQuery = (
  filters: TransactionFilters,
  sort: TransactionSort,
) =>
  infiniteQueryOptions({
    queryKey: [...LISTS, filters, sort] as const,
    queryFn: ({ pageParam }) =>
      dataOf(
        transactionsControllerList<true>({
          query: { ...filters, sort, page: pageParam, limit: PAGE },
        }),
      ),
    initialPageParam: 1,
    getNextPageParam: (last: TransactionListDto) =>
      last.page * last.limit < last.total ? last.page + 1 : undefined,
    staleTime: 0,
  })

export const operationsSumQuery = (filters: TransactionFilters) =>
  queryOptions({
    queryKey: ['transactions', 'summary', filters] as const,
    queryFn: () =>
      dataOf(transactionsControllerSummary<true>({ query: filters })),
    staleTime: 0,
  })

/** One operation, for a panel opened by a link. */
export const operationQuery = (id: string) =>
  queryOptions({
    queryKey: ['transactions', 'one', id] as const,
    queryFn: async () => {
      const { items } = await dataOf(
        transactionsControllerList<true>({ query: { ids: id } }),
      )
      return items.at(0) ?? null
    },
    staleTime: 0,
  })

/** The operation as a list already read holds it. */
export function loadedOperation(id: string): TransactionDto | undefined {
  for (const [, data] of queryClient.getQueriesData<Lists>({
    queryKey: LISTS,
  })) {
    for (const page of data?.pages ?? []) {
      const found = page.items.find((item) => item.id === id)
      if (found) return found
    }
  }
  return undefined
}

const inReview = (key: readonly unknown[]) =>
  (key[2] as TransactionFilters | undefined)?.needsReview === true

/** Writes rows in every list read: at once, before the API answers. */
function patch(updated: readonly TransactionDto[]) {
  const byId = new Map(updated.map((item) => [item.id, item]))
  queryClient.setQueriesData<Lists>(
    { queryKey: LISTS },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => byId.get(item.id) ?? item),
        })),
      },
  )
}

/** Takes rows out of the « À revoir » lists at once (#322). */
function leaveReview(ids: readonly string[]) {
  const gone = new Set(ids)
  queryClient.setQueriesData<Lists>(
    { queryKey: LISTS, predicate: ({ queryKey }) => inReview(queryKey) },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => !gone.has(item.id)),
          total: Math.max(0, page.total - gone.size),
        })),
      },
  )
  queryClient.setQueryData<{ count: number }>(
    ['review-count'],
    (known) =>
      known && { ...known, count: Math.max(0, known.count - gone.size) },
  )
}

/** Everything a change moves is read again; the lists too. */
const settle = () => refreshAll()

const byId = (categories: readonly CategoryDto[]) =>
  new Map(categories.map((category) => [category.id, category]))

/**
 * One change of a row, from the list: drawn at once, put back if refused.
 * `leave`: it takes the row out of « À revoir ».
 */
export async function changeOperation({
  item,
  changes,
  categories,
  leave = false,
}: {
  item: TransactionDto
  changes: RowChanges
  categories: readonly CategoryDto[]
  leave?: boolean
}): Promise<TransactionDto> {
  await queryClient.cancelQueries({ queryKey: LISTS })
  patch([applyChanges(item, changes, byId(categories))])
  if (leave) leaveReview([item.id])
  try {
    const saved = await dataOf(
      transactionsControllerUpdate<true>({
        path: { id: item.id },
        body: changes,
      }),
    )
    patch([saved])
    return saved
  } catch (failure) {
    patch([item])
    throw failure
  } finally {
    void settle()
  }
}

/** « Tout valider »: every row keeps its category and leaves « À revoir ». */
export async function validateOperations(items: readonly TransactionDto[]) {
  const ids = items.map(({ id }) => id)
  await queryClient.cancelQueries({ queryKey: LISTS })
  leaveReview(ids)
  try {
    await transactionsControllerBulkUpdate<true>({
      body: { ids, needsReview: false },
    })
  } finally {
    void settle()
  }
}

/** Back in « À revoir », as before a « Valider ». */
export async function reviewAgain(items: readonly TransactionDto[]) {
  try {
    await transactionsControllerBulkUpdate<true>({
      body: { ids: items.map(({ id }) => id), needsReview: true },
    })
  } finally {
    void settle()
  }
}

/**
 * The same change on every ticked row (#1510), in one request and one
 * database transaction: drawn at once, put back if refused. `leave`: it
 * takes them out of « À revoir ».
 */
export async function changeOperations({
  items,
  changes,
  categories,
  leave = false,
}: {
  items: readonly TransactionDto[]
  changes: BulkChange
  categories: readonly CategoryDto[]
  leave?: boolean
}) {
  const known = byId(categories)
  await queryClient.cancelQueries({ queryKey: LISTS })
  patch(items.map((item) => applyChanges(item, changes, known)))
  if (leave)
    leaveReview(items.filter((item) => item.needsReview).map(({ id }) => id))
  try {
    await transactionsControllerBulkUpdate<true>({
      body: { ...changes, ids: items.map(({ id }) => id) },
    })
  } catch (failure) {
    patch(items)
    throw failure
  } finally {
    void settle()
  }
}

/**
 * « Annuler » of a change of several rows: each one as it was, identical
 * ones in one request; a category for the whole ended a split, made again.
 */
export async function restoreOperations(previous: readonly TransactionDto[]) {
  await queryClient.cancelQueries({ queryKey: LISTS })
  patch(previous)
  try {
    await Promise.all(
      restoreRequests(previous).flatMap(
        ({ body, ids, oneByOne }): Promise<unknown>[] =>
          oneByOne
            ? ids.map((id) =>
                transactionsControllerUpdate<true>({ path: { id }, body }),
              )
            : [
                transactionsControllerBulkUpdate<true>({
                  body: { ...body, ids },
                }),
              ],
      ),
    )
    await Promise.all(
      previous
        .filter((item) => item.splits.length > 0)
        .map((item) =>
          transactionsControllerSplit<true>({
            path: { id: item.id },
            body: { parts: splitParts(item) },
          }),
        ),
    )
  } finally {
    void settle()
  }
}

/**
 * The editor's « Enregistrer » (#435): every change in one request, applied
 * all or nothing by the API.
 */
export async function saveOperation(id: string, body: SaveTransactionEditDto) {
  const saved = await dataOf(
    transactionEditControllerSave<true>({ path: { id }, body }),
  )
  patch([saved])
  void settle()
  return saved
}

/** The people an expense can be shared with (#359). */
export const contactsQuery = queryOptions({
  queryKey: ['contacts'],
  queryFn: () => dataOf(contactsControllerList<true>()),
})

/** The envelopes that can pay an expense (#430). */
export const envelopesQuery = queryOptions({
  queryKey: ['envelopes'],
  queryFn: () => dataOf(envelopesControllerList<true>()),
})
