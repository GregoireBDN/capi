import { createFileRoute } from '@tanstack/react-router'
import { SpendingPage, parseSpendingSearch } from '#/components/spending'

export const Route = createFileRoute('/_app/spending')({
  // Its month is in the app header (#401).
  staticData: {
    monthBar: true,
    pageTabs: { page: 'movements', tab: 'summary' },
  },
  // Filters live in the URL: reload, back/forward and shared links keep them.
  validateSearch: parseSpendingSearch,
  head: () => ({ meta: [{ title: 'Mouvements · Capi' }] }),
  component: SpendingRoute,
})

function SpendingRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SpendingPage
      search={search}
      onSearchChange={(next) =>
        void navigate({ search: next, resetScroll: false })
      }
    />
  )
}
