import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '#/components/legal/LegalPage'
import { TERMS } from '#/components/legal'

/** `/conditions` (#571): terms of use and legal notice, public. */
export const Route = createFileRoute('/conditions')({
  head: () => ({ meta: [{ title: 'Conditions · Capi' }] }),
  component: TermsPage,
})

function TermsPage() {
  return <LegalPage title="Conditions" sections={TERMS} other="privacy" />
}
