import { AppSoon, EmailButton, EmailHuge, EmailLayout } from '#/email/layout'

interface WelcomeEmailProps {
  name: string
  appUrl: string
  /** TestFlight's public link (`TESTFLIGHT_URL`), once there is one. */
  installUrl?: string
}

/**
 * Sent once an invited friend's account is created (#678).
 */
export function WelcomeEmail({ name, appUrl, installUrl }: WelcomeEmailProps) {
  return (
    <EmailLayout
      preview="Ton compte Capi est prêt."
      eyebrow="Bienvenue"
      title={name}
      hero={<EmailHuge lines={['Prêt']} size={146} />}
    >
      <EmailButton href={appUrl}>Ouvrir Capi</EmailButton>
      {installUrl ? (
        <EmailButton href={installUrl} pale>
          Installer l’app
        </EmailButton>
      ) : (
        <AppSoon />
      )}
    </EmailLayout>
  )
}
