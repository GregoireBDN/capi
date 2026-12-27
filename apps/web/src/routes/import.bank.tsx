import { appReturnUrl } from '@capi/shared/bank-connection'
import { createFileRoute } from '@tanstack/react-router'
import { AppReturn, BankReturn } from '#/components/bank-connections'
import { requireUserForReturn } from '#/lib/auth-guard'

/**
 * Where a bank sends the user back after their consent (#1314, ADR 0014). An
 * installed app may hand over to the bank's own, which comes back in the
 * phone's browser: signed out there, the user signs in and comes back here.
 * A consent asked from the phone app (#1502) goes back to it as it came:
 * its browser sheet holds no session, and the app saves the answer itself.
 */
export const Route = createFileRoute('/import/bank')({
  beforeLoad: async ({ location }) => {
    // As written in the address: the router would turn digits into a number.
    const query = new URLSearchParams(location.searchStr)
    const appUrl = appReturnUrl({
      state: query.get('state'),
      code: query.get('code'),
    })
    if (!appUrl) await requireUserForReturn(location.href)
    return { appUrl }
  },
  head: () => ({ meta: [{ title: 'Ma banque · Capi' }] }),
  component: BankReturnPage,
})

function BankReturnPage() {
  const { appUrl } = Route.useRouteContext()
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-8">
      {appUrl ? <AppReturn url={appUrl} /> : <BankReturn />}
    </main>
  )
}
