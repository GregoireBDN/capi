import { EmailButton, EmailHuge, EmailLayout, EmailNote } from '#/email/layout'

interface ResetPasswordEmailProps {
  resetUrl: string
}

export function ResetPasswordEmail({ resetUrl }: ResetPasswordEmailProps) {
  return (
    <EmailLayout
      preview="Choisis un nouveau mot de passe pour Capi."
      eyebrow="Ton compte"
      title="Mot de passe oublié&nbsp;?"
      hero={<EmailHuge lines={['Pas', 'grave']} />}
    >
      <EmailButton href={resetUrl}>En choisir un nouveau</EmailButton>
      <EmailNote>
        Ton lien marche 1&nbsp;heure.
        <br />
        Pas toi ? Ignore ce message, rien ne change.
      </EmailNote>
    </EmailLayout>
  )
}
