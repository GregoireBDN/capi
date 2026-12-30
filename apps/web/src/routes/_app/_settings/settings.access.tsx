import { SETTINGS } from '@capi/shared/settings-list'
import { Navigate, createFileRoute } from '@tanstack/react-router'
import { ScriptKeys } from '#/components/access'
import { PageHeader } from '#/components/app-shell'
import { useAuth } from '#/lib/auth-context'
import { useModules } from '#/lib/modules'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/access')({
  head: () => ({ meta: [{ title: 'Outils connectés · Capi' }] }),
  component: AccessRoute,
})

/**
 * Réglages › Outils connectés (#1780, out of Sécurité at the owner's ask):
 * Claude and the other tools that read Capi. They are listed once, on the
 * Assistants page (#1291), where this leads. While « Assistant IA » is off
 * that page is closed, so the keys a script reads Capi with show here: a
 * script never depends on that switch.
 */
function AccessRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user } = useAuth()
  const assistantsOn = useModules()('assistant')
  if (assistantsOn) return <Navigate to={ROUTES.assistants} replace />
  return (
    <div className="@container space-y-6">
      <PageHeader title={SETTINGS.tools.label} />
      <ScriptKeys email={(user ?? guardUser).email} />
    </div>
  )
}
