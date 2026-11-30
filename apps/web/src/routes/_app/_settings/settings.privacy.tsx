import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { PrivacyNotice } from '#/components/privacy/PrivacyNotice'

export const Route = createFileRoute('/_app/_settings/settings/privacy')({
  head: () => ({ meta: [{ title: 'Vos données ici · Capi' }] }),
  component: PrivacyRoute,
})

/** Réglages › Vos données ici (#552): the testers' notice. */
function PrivacyRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Vos données ici" />
      <PrivacyNotice />
    </div>
  )
}
