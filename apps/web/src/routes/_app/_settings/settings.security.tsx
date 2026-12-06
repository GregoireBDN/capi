import { createFileRoute } from '@tanstack/react-router'
import { SecurityPage } from '#/components/security/SecurityPage'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/_settings/settings/security')({
  head: () => ({ meta: [{ title: 'Sécurité · Capi' }] }),
  component: SecurityRoute,
})

/**
 * Sécurité (#300, simplified 2026-12-06): how the owner signs in, their
 * data's recovery key and where they are signed in, one line each.
 */
function SecurityRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const { email } = user ?? guardUser
  return <SecurityPage email={email} />
}
