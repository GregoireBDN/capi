import { createFileRoute } from '@tanstack/react-router'
import { LegalPage } from '#/components/legal/LegalPage'
import { PRIVACY_POLICY } from '#/components/legal/privacy-policy'
import { PrivacyFactRows } from '#/components/privacy/PrivacyNotice'

/**
 * `/confidentialite` (#571): the privacy policy, public, read before sign-up.
 * The six facts of « Vos données ici » first, in a few words, then the whole
 * policy one question at a time.
 */
export const Route = createFileRoute('/confidentialite')({
  head: () => ({ meta: [{ title: 'Confidentialité · Capi' }] }),
  component: PrivacyPolicyPage,
})

function PrivacyPolicyPage() {
  return (
    <LegalPage
      title="Confidentialité"
      summary={<PrivacyFactRows brief />}
      sections={PRIVACY_POLICY}
      other="terms"
    />
  )
}
