import { createFileRoute } from '@tanstack/react-router'
import { AccountsPage } from '#/components/accounts/AccountsPage'

export const Route = createFileRoute('/_app/accounts/')({
  // Patrimoine's first tab (#713): its tabs on the toolbar, without a month.
  staticData: { pageTabs: { page: 'patrimoine', tab: 'accounts' } },
  head: () => ({ meta: [{ title: 'Comptes · Capi' }] }),
  component: AccountsPage,
})
