import { EmailButton, EmailLayout, EmailSteps, EmailText } from '#/email/layout'

interface WelcomeEmailProps {
  name: string
  appUrl: string
}

/**
 * Sent once an invited friend's account is created (#678): three first
 * steps and a button to open Capi.
 */
export function WelcomeEmail({ name, appUrl }: WelcomeEmailProps) {
  return (
    <EmailLayout
      preview="Votre compte Capi est prêt"
      title={`Bienvenue, ${name}`}
      subtitle="Votre compte Capi est prêt."
    >
      <EmailText>Trois choses pour bien démarrer :</EmailText>
      <EmailSteps
        steps={[
          'Ajoutez Capi à l’écran d’accueil',
          'Créez vos comptes',
          'Importez un relevé de votre banque',
        ]}
      />
      <EmailButton href={appUrl} showLink={false}>
        Ouvrir Capi
      </EmailButton>
    </EmailLayout>
  )
}
