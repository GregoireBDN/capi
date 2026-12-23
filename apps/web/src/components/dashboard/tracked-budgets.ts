import type { QueryClient } from '@tanstack/react-query'
import type { EnvelopesDto } from '#/api/types.gen'
import { envelopesQuery } from '#/components/budget'
import { dashboardLayoutQuery } from './layout/queries'

/** The chosen categories' lines in the chosen order; one without a budget this month is left out. */
export function pickLines<T extends { categoryId: string }>(
  items: T[],
  ids: string[],
): T[] {
  return ids.flatMap((id) => items.find((item) => item.categoryId === id) ?? [])
}

/**
 * « Budgets suivis » as the dashboard shows it, the budgets chosen in its
 * settings; null when the owner took it off the dashboard.
 */
export async function readTrackedBudgets(
  queryClient: QueryClient,
): Promise<EnvelopesDto | null> {
  const { widgets } = await queryClient.fetchQuery(dashboardLayoutQuery)
  const widget = widgets.find(({ type }) => type === 'tracked_budgets')
  if (!widget || widget.hidden) return null
  const chosen = widget.categoryIds ?? null
  const data = await queryClient.fetchQuery(
    envelopesQuery(undefined, { all: chosen !== null }),
  )
  return chosen ? { ...data, items: pickLines(data.items, chosen) } : data
}
