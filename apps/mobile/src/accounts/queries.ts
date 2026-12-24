import { queryOptions } from '@tanstack/react-query'
import { accountsControllerList } from '#/api'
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
