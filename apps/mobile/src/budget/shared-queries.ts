import { queryOptions } from '@tanstack/react-query'
import {
  sharedBudgetsControllerCreate,
  sharedBudgetsControllerCreateLine,
  sharedBudgetsControllerEndLine,
  sharedBudgetsControllerLeave,
  sharedBudgetsControllerLine,
  sharedBudgetsControllerMap,
  sharedBudgetsControllerUpdateLine,
} from '#/api'
import type {
  CreateSharedLineDto,
  MapSharedLineDto,
  UpdateSharedLineDto,
} from '#/api/types.gen'
import { dataOf, refreshAll } from '#/lib/queries'

/** Each member's operations of a shared line (the other's when shared). */
export const sharedLineQuery = (line: string, month: string) =>
  queryOptions({
    queryKey: ['budgets', 'shared', 'line', line, month],
    queryFn: () =>
      dataOf(sharedBudgetsControllerLine<true>({ query: { line, month } })),
  })

/** Starts a shared budget with a linked contact (#561). */
export async function startSharedBudget(contactId: string) {
  const created = await dataOf(
    sharedBudgetsControllerCreate<true>({ body: { contactId } }),
  )
  await refreshAll()
  return created
}

export async function leaveSharedBudget(budgetId: string) {
  await sharedBudgetsControllerLeave<true>({ body: { budgetId } })
  await refreshAll()
}

export async function createSharedLine(body: CreateSharedLineDto) {
  await sharedBudgetsControllerCreateLine<true>({ body })
  await refreshAll()
}

export async function updateSharedLine(body: UpdateSharedLineDto) {
  await sharedBudgetsControllerUpdateLine<true>({ body })
  await refreshAll()
}

/** No line from `month` on, for both; earlier months keep it. */
export async function endSharedLine(lineId: string, month: string) {
  await sharedBudgetsControllerEndLine<true>({ body: { lineId, month } })
  await refreshAll()
}

/** The user's categories that fill a line, and whether the other reads them. */
export async function mapSharedLine(body: MapSharedLineDto) {
  await sharedBudgetsControllerMap<true>({ body })
  await refreshAll()
}
