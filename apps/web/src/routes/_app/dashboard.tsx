import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { DashboardPage } from '#/components/dashboard/DashboardPage'

/**
 * The dashboard follows today (#405): no month bar and no `?month=` (an old
 * link's month is dropped); past months are read in « Bilan du mois ».
 */
export const Route = createFileRoute('/_app/dashboard')({
  validateSearch: checkedSearch(() => ({})),
  head: () => ({ meta: [{ title: 'Tableau de bord · Capi' }] }),
  component: DashboardRoute,
})

function DashboardRoute() {
  return <DashboardPage />
}
