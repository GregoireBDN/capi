import { checkedSearch } from '#/lib/checked-search'
import { isMonth } from '@capi/shared/calendar'
import { createFileRoute } from '@tanstack/react-router'
import { TimePage } from '../../pages/TimePage'

export const Route = createFileRoute('/_admin/dashboard/time')({
  head: () => ({ meta: [{ title: 'Temps passé · Capi Admin' }] }),
  validateSearch: checkedSearch(
    ({ month }: Record<string, unknown>): { month?: string } =>
      typeof month === 'string' && isMonth(month) ? { month } : {},
  ),
  component: TimeRoute,
})

/** The month is in the address, so a reload stays on it. */
function TimeRoute() {
  const { month } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <TimePage
      month={month}
      onMonth={(next) =>
        void navigate({
          // The router's types know Capi's own pages only (`AdminLink`).
          search: { month: next } as never,
          replace: true,
          resetScroll: false,
        })
      }
    />
  )
}
