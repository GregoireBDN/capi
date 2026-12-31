import { createFileRoute } from '@tanstack/react-router'
import { AccountSettings } from '#/components/settings'
import { useAuth } from '#/lib/auth-context'
import { BackToSettings } from '../../shell/BackToSettings'

export const Route = createFileRoute('/_admin/settings/account')({
  head: () => ({ meta: [{ title: 'Compte · Capi Admin' }] }),
  component: AccountRoute,
})

/** The admin's own account; no Google here (ADR 0012). */
function AccountRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const current = user ?? guardUser
  return (
    <BackToSettings>
      <AccountSettings user={current} theme={false} />
    </BackToSettings>
  )
}
