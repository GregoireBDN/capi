import { createFileRoute } from '@tanstack/react-router'
import { SecurityPage } from '#/components/security'
import { useAuth } from '#/lib/auth-context'
import { BackToSettings } from '../../shell/BackToSettings'

export const Route = createFileRoute('/_admin/settings/security')({
  head: () => ({ meta: [{ title: 'Sécurité · Capi Admin' }] }),
  component: SecurityRoute,
})

/** The admin's own account; no Google here (ADR 0012). */
function SecurityRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const current = user ?? guardUser
  return (
    <BackToSettings>
      <SecurityPage email={current.email} />
    </BackToSettings>
  )
}
