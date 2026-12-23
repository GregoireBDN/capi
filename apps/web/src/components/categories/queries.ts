import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import {
  categoriesControllerCreate,
  categoriesControllerRemove,
  categoriesControllerUpdate,
  categoriesControllerUsage,
  transactionsControllerManualSuggestions,
} from '#/api'
import type {
  CreateCategoryDto,
  TransactionKind,
  UpdateCategoryDto,
} from '#/api/types.gen'
import { unwrap } from '#/lib/queries'
import { MINUTE_MS } from '@capi/shared/durations'

export const createCategory = (body: CreateCategoryDto) =>
  unwrap(categoriesControllerCreate({ body, throwOnError: false }))

export const updateCategory = (id: string, body: UpdateCategoryDto) =>
  unwrap(
    categoriesControllerUpdate({ path: { id }, body, throwOnError: false }),
  )

/** What uses a category; off without a category. */
export const categoryUsageQuery = (id: string | undefined) =>
  queryOptions({
    queryKey: ['categories', 'usage', id] as const,
    queryFn: () =>
      unwrap(
        categoriesControllerUsage({
          path: { id: id! },
          throwOnError: false,
        }),
      ),
    enabled: id !== undefined,
    staleTime: 0,
  })

export const deleteCategory = (id: string, reassignTo?: string) =>
  unwrap(
    categoriesControllerRemove({
      path: { id },
      ...(reassignTo ? { query: { reassignTo } } : {}),
      throwOnError: false,
    }),
  )

/**
 * Names and colours show on every page (charts, budget, transactions): refetch
 * everything so they change right away.
 */
export async function afterCategoriesChanged(queryClient: QueryClient) {
  await queryClient.invalidateQueries()
}

/**
 * Labels and categories offered first when entering a transaction of this
 * kind by hand (#196). Under `transactions`, so every save refetches it.
 */
export const manualSuggestionsQuery = (kind: TransactionKind) =>
  queryOptions({
    queryKey: ['transactions', 'manual-suggestions', kind] as const,
    queryFn: () =>
      unwrap(
        transactionsControllerManualSuggestions({
          query: { kind },
          throwOnError: false,
        }),
      ),
    staleTime: 5 * MINUTE_MS,
  })
