import { queryOptions } from '@tanstack/react-query'
import {
  accountsControllerBalanceHistory,
  accountsControllerCreate,
  accountsControllerDeletionPreview,
  accountsControllerFindOne,
  accountsControllerList,
  accountsControllerMonthFlows,
  accountsControllerRemove,
  accountsControllerUpdate,
  accountSnapshotsControllerPerformance,
  accountSnapshotsControllerRemove,
  accountSnapshotsControllerUpsert,
  importsControllerList,
  interestControllerInterest,
  interestControllerRemoveRate,
  interestControllerSetRate,
} from '#/api'
import type {
  CreateAccountDto,
  UpdateAccountDto,
  UpsertSnapshotDto,
} from '#/api/types.gen'
import { dataOf } from '#/lib/queries'

/** Archived accounts (the list leaves them out by default). */
export const archivedAccountsQuery = queryOptions({
  queryKey: ['accounts', 'archived'],
  queryFn: async () =>
    (
      await dataOf(
        accountsControllerList<true>({ query: { includeArchived: true } }),
      )
    ).filter((account) => account.archivedAt !== null),
})

/** One account, open or archived. Read again each time its page shows. */
export const accountQuery = (id: string) =>
  queryOptions({
    queryKey: ['accounts', id],
    queryFn: () => dataOf(accountsControllerFindOne<true>({ path: { id } })),
    staleTime: 0,
  })

/** Daily balance of a cash account over 12 months, and its import status. */
export const balanceHistoryQuery = (id: string) =>
  queryOptions({
    queryKey: ['accounts', id, 'balance-history'],
    queryFn: () =>
      dataOf(accountsControllerBalanceHistory<true>({ path: { id } })),
    staleTime: 0,
  })

/** Money in and out of a cash account over its default month. */
export const monthFlowsQuery = (id: string) =>
  queryOptions({
    queryKey: ['accounts', id, 'month-flows'],
    queryFn: () => dataOf(accountsControllerMonthFlows<true>({ path: { id } })),
    staleTime: 0,
  })

/** An account's typed values, oldest first, and what they say. */
export const performanceQuery = (id: string) =>
  queryOptions({
    queryKey: ['accounts', id, 'performance'],
    queryFn: () =>
      dataOf(accountSnapshotsControllerPerformance<true>({ path: { id } })),
    staleTime: 0,
  })

/** Every import, the newest first. */
export const importsQuery = queryOptions({
  queryKey: ['imports'],
  queryFn: () => dataOf(importsControllerList<true>()),
  staleTime: 0,
})

/** The account's value at the end of a day, typed: added or corrected. */
export const saveSnapshot = (
  id: string,
  date: string,
  body: UpsertSnapshotDto,
) =>
  dataOf(accountSnapshotsControllerUpsert<true>({ path: { id, date }, body }))

/** A typed value taken away: the day goes back to what is computed. */
export const removeSnapshot = (id: string, date: string) =>
  accountSnapshotsControllerRemove<true>({ path: { id, date } })

/** A savings account's rate and its interest this year (#2001). */
export const interestQuery = (id: string) =>
  queryOptions({
    queryKey: ['accounts', id, 'interest'],
    queryFn: () => dataOf(interestControllerInterest<true>({ path: { id } })),
    staleTime: 0,
  })

/** The rate that applies from `date` on. */
export const saveRate = (id: string, date: string, bps: number) =>
  dataOf(interestControllerSetRate<true>({ path: { id, date }, body: { bps } }))

export const removeRate = (id: string, date: string) =>
  dataOf(interestControllerRemoveRate<true>({ path: { id, date } }))

/** A new account. */
export const createAccount = (body: CreateAccountDto) =>
  dataOf(accountsControllerCreate<true>({ body }))

/** An account renamed, followed otherwise, archived or reactivated. */
export const updateAccount = (id: string, body: UpdateAccountDto) =>
  dataOf(accountsControllerUpdate<true>({ path: { id }, body }))

/** What deleting the account would remove, kind by kind. */
export const deletionPreviewQuery = (id: string) =>
  queryOptions({
    queryKey: ['accounts', id, 'deletion-preview'],
    queryFn: () =>
      dataOf(accountsControllerDeletionPreview<true>({ path: { id } })),
    staleTime: 0,
  })

/** The account and everything it holds, gone for good. */
export const deleteAccount = (id: string) =>
  accountsControllerRemove<true>({ path: { id } })
