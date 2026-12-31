import { createFileRoute } from '@tanstack/react-router'
import { KeyScreen } from '#/components/welcome'
import { useAuth } from '#/lib/auth-context'

export const Route = createFileRoute('/_app/code-anti-oubli')({
  head: () => ({ meta: [{ title: 'Code anti-oubli · Capi' }] }),
  component: RecoveryKeyPage,
})

/**
 * The « Code anti-oubli » on a screen of its own, opened from Réglages ›
 * Sécurité only (`components/welcome/KeyScreen`).
 */
function RecoveryKeyPage() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  return <KeyScreen email={(user ?? guardUser).email} />
}
