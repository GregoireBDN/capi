import { FAMILY_WORDS } from '@capi/shared/notifications'
import { isSubject, SUBJECTS } from '@capi/shared/notification-subjects'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { PageHeader, PageTile } from '#/components/app-shell'
import { NotificationSubjectPage } from '#/components/notifications'
import { Glyph } from '#/components/shared'
import { ROUTES } from '#/lib/routes'

export const Route = createFileRoute(
  '/_app/_settings/settings/notifications_/$subject',
)({
  loader: ({ params: { subject } }) => {
    if (!isSubject(subject)) throw notFound()
    return { subject }
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [{ title: `${FAMILY_WORDS[loaderData.subject].label} · Capi` }]
      : [],
  }),
  component: SubjectRoute,
})

/** Réglages › Notifications › one subject (#1645). */
function SubjectRoute() {
  const { subject } = Route.useLoaderData()
  return (
    <div className="@container space-y-6">
      <PageHeader
        title={FAMILY_WORDS[subject].label}
        back={{ label: 'Notifications', to: ROUTES.settingsNotifications }}
        leading={
          <PageTile icon={<Glyph name={SUBJECTS[subject].glyph} />} back />
        }
      />
      <NotificationSubjectPage family={subject} />
    </div>
  )
}
