import { queryOptions } from '@tanstack/react-query'
import { categoryRefusal } from '@capi/shared/categories'
import {
  categoriesControllerCreate,
  categoriesControllerRemove,
  categoriesControllerUpdate,
  categoriesControllerUsage,
} from '#/api'
import type { CreateCategoryDto, UpdateCategoryDto } from '#/api/types.gen'
import { dataOf, queryClient } from '#/lib/queries'
import { refusal } from '#/lib/refusal'
import { saveFailure } from '#/lib/session-fetch'

/** What uses a category: asked each time, a rule may have come since. */
export const usageQuery = (id: string) =>
  queryOptions({
    queryKey: ['categories', 'usage', id],
    queryFn: () => dataOf(categoriesControllerUsage<true>({ path: { id } })),
    staleTime: 0,
  })

/**
 * Names, colours and icons show on every page (budget, operations, charts):
 * everything is read again, so they change at once.
 */
const changed = () => void queryClient.invalidateQueries()

export async function createCategory(body: CreateCategoryDto) {
  const saved = await dataOf(categoriesControllerCreate<true>({ body }))
  changed()
  return saved
}

export async function updateCategory(id: string, body: UpdateCategoryDto) {
  const saved = await dataOf(
    categoriesControllerUpdate<true>({ path: { id }, body }),
  )
  changed()
  return saved
}

/** `reassignTo`: the category its operations, rules and budgets move to. */
export async function removeCategory(id: string, reassignTo?: string) {
  await categoriesControllerRemove<true>({
    path: { id },
    ...(reassignTo ? { query: { reassignTo } } : {}),
  })
  changed()
}

/** Why a category was not saved: the API's refusal, else the panel's words. */
export const categoryFailure = (error: unknown): string =>
  categoryRefusal(refusal(error)) ?? saveFailure(error)
