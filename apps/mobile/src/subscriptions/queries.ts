import { queryOptions } from '@tanstack/react-query'
import {
  recurringControllerConfirm,
  recurringControllerDetect,
  recurringControllerList,
  recurringControllerUpdate,
} from '#/api'
import type { RecurringItemDto, UpdateRecurringItemDto } from '#/api/types.gen'
import { dataOf, queryClient, refreshAll } from '#/lib/queries'

const LIST = ['recurring'] as const

/**
 * Every item (suggested, confirmed, dismissed) with its stats. Read again
 * each time the page shows: an import or the web app changes it.
 */
export const itemsQuery = queryOptions({
  queryKey: LIST,
  queryFn: () => dataOf(recurringControllerList<true>()),
  staleTime: 0,
})

/**
 * One change of an item. The list holds it at once; the totals, the
 * forecast and what waits are read again.
 */
export async function updateItem(id: string, body: UpdateRecurringItemDto) {
  const saved = await dataOf(
    recurringControllerUpdate<true>({ path: { id }, body }),
  )
  queryClient.setQueryData<RecurringItemDto[]>(LIST, (items) =>
    items?.map((item) => (item.id === id ? saved : item)),
  )
  void refreshAll()
  return saved
}

/** « Tout confirmer »: the confident suggestions in one request. */
export async function confirmItems(ids: string[]) {
  const answer = await dataOf(
    recurringControllerConfirm<true>({ body: { ids } }),
  )
  await refreshAll()
  return answer
}

/** Looks for series again over every transaction. */
export async function detectItems() {
  const answer = await dataOf(recurringControllerDetect<true>())
  await refreshAll()
  return answer
}
