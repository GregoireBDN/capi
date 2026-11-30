import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { EmailSettingsPanel } from '#/components/email-settings/EmailSettingsPanel'

export const Route = createFileRoute('/_app/_settings/settings/emails')({
  head: () => ({ meta: [{ title: 'Emails · Capi' }] }),
  component: EmailsRoute,
})

/** Réglages › Emails (#677): the admin checks that emails leave. */
function EmailsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Emails" />
      <EmailSettingsPanel />
    </div>
  )
}
