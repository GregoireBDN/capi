import { EmailButton, EmailLayout, EmailSteps, EmailText } from '#/email/layout'

interface InvitationEmailProps {
  signUpUrl: string
  /** TestFlight's public link (`TESTFLIGHT_URL`), once there is one. */
  installUrl?: string
  invitedBy: string | null
  name: string
}

/**
 * The invitation (#546, look #678). Nothing tracks it: no pixel, no
 * redirect; the link goes straight to the sign-up page, its code in the
 * fragment, and opens in the iPhone app when it is installed (#1666). The
 * app comes first, with its own button; until
 * TestFlight's public link exists, Apple's own email installs it.
 */
export function InvitationEmail({
  signUpUrl,
  installUrl,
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
      {installUrl ? (
        <>
          <EmailSteps steps={['Installez l’app sur votre iPhone']} />
          <EmailButton href={installUrl} showLink={false} apart>
            Installer l’app
          </EmailButton>
          <EmailSteps start={2} steps={['Puis créez votre compte']} />
        </>
      ) : (
        <EmailSteps
          steps={[
            'Installez Capi avec TestFlight',
            'Créez votre compte ci-dessous',
          ]}
        />
      )}
      <EmailButton href={signUpUrl} note="Valable 7 jours, une seule fois.">
        Créer mon compte
      </EmailButton>
    </EmailLayout>
  )
}
