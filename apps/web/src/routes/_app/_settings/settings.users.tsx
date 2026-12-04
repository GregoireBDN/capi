import { createFileRoute, redirect } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { UsersAdminPage } from '#/components/admin-users/UsersAdminPage'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/users')({
  // Admin only (#546, #560): anyone else is sent back to Réglages.
  beforeLoad: ({ context }) => {
    if (context.user.role !== 'admin') throw redirect({ to: ROUTES.settings })
  },
  head: () => ({ meta: [{ title: 'Utilisateurs · Capi' }] }),
  component: UsersRoute,
})

/** Réglages › Utilisateurs (#560): the accounts of this Capi, admin only. */
function UsersRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Utilisateurs" />
      <UsersAdminPage />
    </div>
  )
}
