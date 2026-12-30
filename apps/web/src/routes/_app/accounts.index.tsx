import { checkedSearch } from '#/lib/checked-search'
import { createFileRoute } from '@tanstack/react-router'
import { AccountsPage } from '#/components/accounts/AccountsPage'

/** `?soldes=1` opens « Mes soldes » (#775), from « À faire ». */
export interface AccountsSearch {
  soldes?: true
}

export const Route = createFileRoute('/_app/accounts/')({
  validateSearch: checkedSearch(
    (search: Record<string, unknown>): AccountsSearch =>
      search.soldes === 1 || search.soldes === '1' || search.soldes === true
        ? { soldes: true }
        : {},
  ),
  // Patrimoine is the accounts alone since Épargne left as Réserves (#996).
  head: () => ({ meta: [{ title: 'Patrimoine · Capi' }] }),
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
