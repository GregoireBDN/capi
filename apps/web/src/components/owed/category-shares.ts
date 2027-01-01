import { queryOptions } from '@tanstack/react-query'
import {
  categorySharesControllerList,
  categorySharesControllerShare,
} from '#/api'
import type { SharedCategoryDto, ShareCategoryDto } from '#/api/types.gen'
import { useModuleQuery } from '#/lib/modules'
import { unwrap } from '#/lib/queries'
import { owedKeys } from './queries'

/** The categories always shared with someone (#1879). */
export const categorySharesQuery = queryOptions({
  queryKey: owedKeys.categories,
  queryFn: () => unwrap(categorySharesControllerList({ throwOnError: false })),
})

const NONE: readonly SharedCategoryDto[] = []

/** The same for the core screens: none while the module is off (#982). */
export const useCategoryShares = () =>
  useModuleQuery('shared-expenses', categorySharesQuery).data ?? NONE

/** Everyone a category is shared with; an empty list stops it. */
export const shareCategory = (categoryId: string, body: ShareCategoryDto) =>
  unwrap(
    categorySharesControllerShare({
      path: { categoryId },
      body,
      throwOnError: false,
    }),
  )
