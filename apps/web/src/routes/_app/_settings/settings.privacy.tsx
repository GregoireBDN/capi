import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell'
import { PrivacyCards, PrivacyRows } from '#/components/privacy'

export const Route = createFileRoute('/_app/_settings/settings/privacy')({
  head: () => ({ meta: [{ title: 'Confidentialité · Capi' }] }),
  component: PrivacyRoute,
})

/** Réglages › Confidentialité (#552, #1855): the cards, then three rows. */
function PrivacyRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Confidentialité" />
      <PrivacyCards />
      <PrivacyRows />
    </div>
  )
}
