import { EmailButton, EmailLayout } from '#/email/layout'

interface VerifyEmailProps {
  verifyUrl: string
}

export function VerifyEmail({ verifyUrl }: VerifyEmailProps) {
  return (
    <EmailLayout
      preview="Confirmez votre adresse pour activer votre compte Capi"
      title="Confirmez votre adresse"
      subtitle="Un clic, et votre compte Capi est activé."
      footnote="Pas vous ? Ignorez ce message."
    >
      <EmailButton href={verifyUrl} note="Valable 24 heures.">
        Confirmer mon adresse
      </EmailButton>
    </EmailLayout>
  )
}
