import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { TransactionsPage } from '#/components/transactions/TransactionsPage'
import { StaleValuesReminder } from '#/components/review'
import { parseTransactionsSearch } from '#/components/transactions'

export const Route = createFileRoute('/_app/transactions')({
  // Filters live in the URL: reload, back/forward and shared links keep them.
  validateSearch: checkedSearch(parseTransactionsSearch),
  head: () => ({ meta: [{ title: 'Opérations · Capi' }] }),
  component: TransactionsRoute,
})

function TransactionsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <TransactionsPage
      search={search}
      // The investment values to update, as the review queue had them.
      staleValues={<StaleValuesReminder />}
      onSearchChange={(next, options) =>
        void navigate({
          search: next,
          replace: options?.replace,
          resetScroll: false,
        })
      }
    />
  )
}
