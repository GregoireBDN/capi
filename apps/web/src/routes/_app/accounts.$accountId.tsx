import { checkedSearch } from '#/lib/checked-search'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Navigate } from '@tanstack/react-router'
import { moduleOfAccountType } from '@capi/shared/modules'
import { accountQuery, validateAccountSearch } from '#/components/account-core'
import { AccountDetailPage } from '#/components/accounts/AccountDetailPage'
import { useModuleClosed, useModules } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/accounts/$accountId')({
  // `?from=savings&month=2026-10`: the page it was opened from (#324).
  validateSearch: checkedSearch(validateAccountSearch),
  head: () => ({ meta: [{ title: 'Compte · Capi' }] }),
  component: AccountRoute,
})

function AccountRoute() {
  const { accountId } = Route.useParams()
  const search = Route.useSearch()
  const account = useQuery(accountQuery(accountId))
  const isOn = useModules()
  const isClosed = useModuleClosed()
  // An account of a switched-off kind (a PEA with « PEA » off, #983) closes
  // like a module's page: Réglages › Modules, on its card.
  const module = account.data && moduleOfAccountType(account.data.type)
  if (module && isClosed(module))
    return <Navigate to={ROUTES.accounts} replace />
  if (module && !isOn(module)) {
    return <Navigate to={ROUTES.settingsModules} search={{ module }} replace />
  }
  return <AccountDetailPage accountId={accountId} origin={search} />
}
