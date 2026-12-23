import { createFileRoute } from '@tanstack/react-router'
import { BankReturn } from '#/components/bank-connections'
import { requireUserForReturn } from '#/lib/auth-guard'

/**
 * Where a bank sends the user back after their consent (#1314, ADR 0014). An
 * installed app may hand over to the bank's own, which comes back in the
 * phone's browser: signed out there, the user signs in and comes back here.
 */
export const Route = createFileRoute('/import/bank')({
  beforeLoad: async ({ location }) => {
    await requireUserForReturn(location.href)
  },
  head: () => ({ meta: [{ title: 'Ma banque · Capi' }] }),
  component: BankReturnPage,
})

function BankReturnPage() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-8">
      <BankReturn />
    </main>
  )
}
