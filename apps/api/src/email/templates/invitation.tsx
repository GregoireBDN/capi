import { EmailButton, EmailLayout, EmailSteps, EmailText } from '#/email/layout'

interface InvitationEmailProps {
  signUpUrl: string
  invitedBy: string | null
  name: string
}

/**
 * The invitation (#546, look #678). Nothing tracks it: no pixel, no
 * redirect; the link goes straight to the sign-up page, its code in the
 * fragment, and opens in the iPhone app when it is installed (#1666). The
 * steps put the app first: TestFlight sends its own invitation.
 */
export function InvitationEmail({
  signUpUrl,
  invitedBy,
  name,
}: InvitationEmailProps) {
  const who = invitedBy ?? 'On'
  return (
    <EmailLayout
      preview={`${who} vous invite sur Capi`}
      title={invitedBy ? `${invitedBy} vous invite` : 'Votre invitation'}
      subtitle="Capi : vos comptes et votre budget, simplement."
      footnote="Pas pour vous ? Ignorez ce message, le lien expirera seul."
    >
      <EmailText>Bonjour {name},</EmailText>
      <EmailSteps
        steps={[
          'Installez Capi avec TestFlight',
          'Créez votre compte ci-dessous',
        ]}
      />
      <EmailButton href={signUpUrl} note="Valable 7 jours, une seule fois.">
        Créer mon compte
      </EmailButton>
    </EmailLayout>
  )
}
