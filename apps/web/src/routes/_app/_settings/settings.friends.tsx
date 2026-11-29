import { createFileRoute, redirect } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { FriendsSettings } from '#/components/invitations/FriendsSettings'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute('/_app/_settings/settings/friends')({
  // Admin only (#546): anyone else is sent back to Réglages.
  beforeLoad: ({ context }) => {
    if (context.user.role !== 'admin') throw redirect({ to: ROUTES.settings })
  },
  head: () => ({ meta: [{ title: 'Amis · Capi' }] }),
  component: FriendsRoute,
})

/** Réglages › Amis (#546): invite someone to their own Capi account. */
function FriendsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader
        title="Amis"
        description="Chacun a son compte et ne voit que ses données."
      />
      <FriendsSettings />
    </div>
  )
}
