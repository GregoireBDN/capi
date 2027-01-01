import { queryOptions, useQuery } from '@tanstack/react-query'
import {
  categorySharesControllerList,
  categorySharesControllerShare,
} from '#/api'
import type { ShareCategoryDto, SharedCategoryDto } from '#/api/types.gen'
import { dataOf, refreshAll, useModules } from '#/lib/queries'

/** The categories always shared with someone (#1879). */
export const categorySharesQuery = queryOptions({
  queryKey: ['owed', 'categories'],
  queryFn: () => dataOf(categorySharesControllerList<true>()),
})

const NONE: readonly SharedCategoryDto[] = []

/** The same for the other screens: none while the module is off (#982). */
export function useCategoryShares(): readonly SharedCategoryDto[] {
  const on = useModules()('shared-expenses')
  return useQuery({ ...categorySharesQuery, enabled: on }).data ?? NONE
}

/** Everyone a category is shared with; an empty list stops it. */
export async function shareCategory(
  categoryId: string,
  body: ShareCategoryDto,
) {
  await categorySharesControllerShare<true>({ path: { categoryId }, body })
  await refreshAll()
}
