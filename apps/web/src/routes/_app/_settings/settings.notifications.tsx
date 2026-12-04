import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { NotificationsPage } from '#/components/notifications/NotificationsPage'

export const Route = createFileRoute('/_app/_settings/settings/notifications')({
  head: () => ({ meta: [{ title: 'Notifications · Capi' }] }),
  component: NotificationsRoute,
})

/** Réglages › Notifications (#722): every notification, on or off. */
function NotificationsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Notifications" />
      <NotificationsPage />
    </div>
  )
}
