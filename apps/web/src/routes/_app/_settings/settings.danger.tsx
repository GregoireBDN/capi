import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { DeleteAccountSteps } from '#/components/profile/DeleteAccountSteps'
import { useAuth } from '#/lib/auth-context'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/danger')({
  head: () => ({ meta: [{ title: 'Supprimer le compte · Capi' }] }),
  component: DangerRoute,
})

/** Supprimer le compte (#300): the deletion steps, alone on their screen. */
function DangerRoute() {
  const { user: guardUser } = Route.useRouteContext()
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  return (
    <div className="@container space-y-6">
      <PageHeader title="Supprimer le compte" />
      <DeleteAccountSteps
        email={(user ?? guardUser).email}
        onDeleted={async () => {
          await logout()
          await navigate({ to: ROUTES.auth })
        }}
      />
    </div>
  )
}
