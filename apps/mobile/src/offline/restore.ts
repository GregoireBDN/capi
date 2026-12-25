import { suggestionsQuery } from '#/add/queries'
import type { AccountDto, CategoryDto } from '#/api/types.gen'
import type { KeptLists } from '#/lib/offline/phone'
import { accountsQuery, categoriesQuery, queryClient } from '#/lib/queries'

/** A kept category as the add panel reads one: nothing else is known. */
const categoryOf = (kept: KeptLists['categories'][number]): CategoryDto => ({
  ...kept,
  archivedAt: null,
  createdAt: '',
  updatedAt: '',
})

/** A kept account as the add panel reads one: no balance, no date. */
const accountOf = (
  kept: KeptLists['accounts'][number],
  position: number,
): AccountDto => ({
  ...kept,
  position,
  institution: null,
  archivedAt: null,
  balanceCents: null,
  balanceDate: null,
  cryptoSource: null,
  cryptoProvider: null,
  cryptoSyncedAt: null,
  investedBaseCents: null,
  investedBaseOn: null,
  openedOn: null,
  balanceOnly: false,
  expiresOn: null,
  createdAt: '',
  updatedAt: '',
})

/**
 * Without a network, the add panel reads the lists the phone kept instead of
 * the server's (#1353). `enter` forgets them once the server answers again.
 */
export function offerKept(lists: KeptLists) {
  queryClient.setQueryData(
    categoriesQuery.queryKey,
    lists.categories.map(categoryOf),
  )
  queryClient.setQueryData(
    accountsQuery.queryKey,
    lists.accounts.map(accountOf),
  )
  for (const kind of ['expense', 'income'] as const)
    queryClient.setQueryData(suggestionsQuery(kind).queryKey, {
      items: [],
      categoryIds: lists.mostUsed[kind],
    })
}
