import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell'
import {
  DatabaseAccesses,
  PrivacyNotice,
  TesterNotice,
} from '#/components/privacy'

export const Route = createFileRoute('/_app/_settings/settings/privacy')({
  head: () => ({ meta: [{ title: 'Confidentialité · Capi' }] }),
  component: PrivacyRoute,
})

/**
 * Réglages › Confidentialité (#552): the testers' notice, what is counted
 * of a tester (#1523), and the operator's database accesses
 * (« Transparence », #743).
 */
function PrivacyRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Confidentialité" />
      <PrivacyNotice
        tester={<TesterNotice />}
        transparency={<DatabaseAccesses />}
      />
    </div>
  )
}
