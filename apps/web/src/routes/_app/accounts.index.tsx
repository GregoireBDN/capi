import { createFileRoute } from '@tanstack/react-router'
import { AccountsPage } from '#/components/accounts/AccountsPage'

/** `?soldes=1` opens « Mes soldes » (#775), from « À faire ». */
export interface AccountsSearch {
  soldes?: true
}

export const Route = createFileRoute('/_app/accounts/')({
  validateSearch: (search: Record<string, unknown>): AccountsSearch =>
    search.soldes === 1 || search.soldes === '1' || search.soldes === true
      ? { soldes: true }
      : {},
  // Patrimoine's first tab (#713): its tabs on the toolbar, without a month.
  staticData: { pageTabs: { page: 'patrimoine', tab: 'accounts' } },
  head: () => ({ meta: [{ title: 'Comptes · Capi' }] }),
  component: AccountsRoute,
})

function AccountsRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <AccountsPage
      balancesOpen={search.soldes === true}
      onBalancesOpenChange={(open) =>
        void navigate({ search: open ? { soldes: true } : {}, replace: true })
      }
    />
  )
}
