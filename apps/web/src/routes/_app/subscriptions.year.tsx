import { createFileRoute } from '@tanstack/react-router'
import { YearAheadPage } from '#/components/year-ahead'
import { checkedSearch } from '#/lib/checked-search'

interface YearAheadSearch {
  /** The month shown at first, `YYYY-MM` (from Abonnements, #1878). */
  month?: string
}

export const Route = createFileRoute('/_app/subscriptions/year')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): YearAheadSearch =>
      typeof search.month === 'string' && /^\d{4}-\d{2}$/.test(search.month)
        ? { month: search.month }
        : {},
  ),
  head: () => ({ meta: [{ title: 'L’année qui vient · Capi' }] }),
  component: YearAheadRoute,
})

function YearAheadRoute() {
  const { month } = Route.useSearch()
  return <YearAheadPage month={month} />
}
