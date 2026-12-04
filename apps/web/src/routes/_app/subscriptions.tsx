import { createFileRoute } from '@tanstack/react-router'
import { SubscriptionsPage } from '#/components/subscriptions/SubscriptionsPage'

export const Route = createFileRoute('/_app/subscriptions')({
  // Budget's second tab (#711): its tabs on the toolbar, without a month.
  staticData: { pageTabs: { page: 'budget', tab: 'subscriptions' } },
  head: () => ({ meta: [{ title: 'Abonnements · Capi' }] }),
  component: SubscriptionsPage,
})
