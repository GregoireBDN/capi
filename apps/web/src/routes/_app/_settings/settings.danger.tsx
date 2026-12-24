import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Trash2Icon } from 'lucide-react'
import { PageHeader, PageTile } from '#/components/app-shell'
import { DeleteAccountSteps } from '#/components/profile'
import { useAuth } from '#/lib/auth-context'
import { wipeQueue } from '#/lib/offline/queue'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/danger')({
  head: () => ({ meta: [{ title: 'Supprimer le compte · Capi' }] }),
  component: DangerRoute,
})

/** Supprimer le compte (#786): the deletion steps, under Réglages › Compte. */
function DangerRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Supprimer le compte"
        back={{ label: 'Compte', to: ROUTES.settingsAccount }}
        leading={<PageTile icon={<Trash2Icon />} back />}
      />
      <DeleteAccountSteps
        email={(user ?? guardUser).email}
        onDeleted={async () => {
          await wipeQueue().catch(() => undefined)
          await logout()
          await navigate({ to: ROUTES.auth })
        }}
      />
    </div>
  )
}
