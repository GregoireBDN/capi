import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { TransactionDto } from '#/api/types.gen'
import { manualSuggestionsQuery } from '#/components/categories'
import { pickableCategories } from '@capi/shared/categories'
import { entryKinds } from '@capi/shared/category-sections'
import type { EditFields } from '@capi/shared/transaction-edit'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { isTransactional } from '@capi/shared/manual-entry'

/**
 * What `ManualTransactionSheet` offers to choose from: the kind's
 * categories in their order, the one a new expense starts with, and the
 * accounts an operation can be on.
 */
export function useManualLists({
  open,
  manual,
  item,
  suggestedCategoryIds,
}: {
  open: boolean
  manual: { fields: Pick<EditFields, 'kind' | 'direction'> }
  item: TransactionDto | undefined
  suggestedCategoryIds: readonly string[]
}) {
  const { kind, direction } = manual.fields
  const categories = useQuery({ ...categoriesQuery, enabled: open })
  const accounts = useQuery({ ...accountsQuery, enabled: open })
  const suggestions = useQuery({
    // Money in keeps the labels of an income, refund or not (#1834).
    ...manualSuggestionsQuery(entryKinds(kind, direction === 'in')[0]),
    enabled: open,
  })

  const kindCategories = useMemo(() => {
    const all = pickableCategories(
      categories.data ?? [],
      item?.categoryId,
    ).filter((category) => category.kind === kind)
    // The envelopes first, then the kind's most used, then by name.
    const ordered = [
      ...suggestedCategoryIds,
      ...(suggestions.data?.categoryIds ?? []),
    ]
    const rank = (categoryKey: string) => {
      const index = ordered.indexOf(categoryKey)
      return index === -1 ? ordered.length : index
    }
    return [...all].sort(
      (a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name, 'fr'),
    )
  }, [
    categories.data,
    item?.categoryId,
    suggestedCategoryIds,
    suggestions.data?.categoryIds,
    kind,
  ])

  // A new expense gets the category most used for the kind (else the first
  // listed), once the most used are known or failed to load.
  const defaultCategoryId = useMemo(() => {
    if (suggestions.isPending || kindCategories.length === 0) return null
    const mostUsed = suggestions.data?.categoryIds.find((categoryKey) =>
      kindCategories.some((category) => category.id === categoryKey),
    )
    return mostUsed ?? kindCategories[0].id
  }, [suggestions.isPending, suggestions.data, kindCategories])

  const cashAccounts = useMemo(
    () =>
      (accounts.data ?? []).filter(
        (account) =>
          isTransactional(account) &&
          (!account.archivedAt || account.id === item?.accountId),
      ),
    [accounts.data, item?.accountId],
  )

  return {
    categories,
    accounts,
    suggestions,
    kindCategories,
    defaultCategoryId,
    cashAccounts,
  }
}
