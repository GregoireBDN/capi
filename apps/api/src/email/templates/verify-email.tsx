import { EmailHugeButton, EmailLayout, EmailNote } from '#/email/layout'

interface VerifyEmailProps {
  verifyUrl: string
}

export function VerifyEmail({ verifyUrl }: VerifyEmailProps) {
  return (
    <EmailLayout
      preview="Un clic, et ton compte Capi est prêt."
      eyebrow="Ton compte"
      title="C’est bien ton adresse&nbsp;?"
      hero={<EmailHugeButton href={verifyUrl}>Oui</EmailHugeButton>}
    >
      <EmailNote>
        Ton lien marche 24&nbsp;heures.
        <br />
        Pas toi ? Ignore ce message.
      </EmailNote>
    </EmailLayout>
  )
}
