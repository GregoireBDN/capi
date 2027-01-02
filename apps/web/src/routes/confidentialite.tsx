import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '#/components/legal/LegalPage'
import { PRIVACY_POLICY } from '#/components/legal'
import { PrivacyCards } from '#/components/privacy'

/**
 * `/confidentialite` (#571): the privacy policy, public, read before sign-up.
 * The posters of Réglages › Confidentialité first, then the whole policy one
 * question at a time.
 */
export const Route = createFileRoute('/confidentialite')({
  head: () => ({ meta: [{ title: 'Confidentialité · Capi' }] }),
  component: PrivacyPolicyPage,
})

function PrivacyPolicyPage() {
  return (
    <LegalPage
      page="privacy"
      posters={<PrivacyCards />}
      sections={PRIVACY_POLICY}
    />
  )
}
