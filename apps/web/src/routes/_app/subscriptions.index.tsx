import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { SubscriptionsPage } from '#/components/subscriptions'

interface SubscriptionsSearch {
  /** Only what is paid from this account (from its page, #1277). */
  account?: string
}

export const Route = createFileRoute('/_app/subscriptions/')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): SubscriptionsSearch =>
      typeof search.account === 'string' && search.account !== ''
        ? { account: search.account }
        : {},
  ),
  head: () => ({ meta: [{ title: 'Abonnements · Capi' }] }),
  component: SubscriptionsRoute,
})

function SubscriptionsRoute() {
  const { account } = Route.useSearch()
  return <SubscriptionsPage accountId={account} />
}
