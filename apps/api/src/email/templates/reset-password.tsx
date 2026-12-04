import { EmailButton, EmailLayout } from '#/email/layout'

interface ResetPasswordEmailProps {
  resetUrl: string
}

export function ResetPasswordEmail({ resetUrl }: ResetPasswordEmailProps) {
  return (
    <EmailLayout
      preview="Choisissez un nouveau mot de passe Capi"
      title="Nouveau mot de passe"
      subtitle="Choisissez-en un nouveau pour votre compte Capi."
      footnote="Pas demandé ? Ignorez ce message, votre mot de passe ne change pas."
    >
      <EmailButton href={resetUrl} note="Valable 1 heure.">
        Choisir un mot de passe
      </EmailButton>
    </EmailLayout>
  )
}
