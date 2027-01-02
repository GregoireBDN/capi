import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '#/components/legal/LegalPage'
import { TERMS, TERMS_CARDS } from '#/components/legal'
import { PosterRow } from '#/components/posters'

/** `/conditions` (#571): terms of use and legal notice, public. */
export const Route = createFileRoute('/conditions')({
  head: () => ({ meta: [{ title: 'Conditions · Capi' }] }),
  component: TermsPage,
})

function TermsPage() {
  return (
    <LegalPage
      page="terms"
      posters={<PosterRow label="L’essentiel" cards={TERMS_CARDS} />}
      sections={TERMS}
    />
  )
}
