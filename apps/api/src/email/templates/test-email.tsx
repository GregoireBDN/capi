import { EmailLayout, EmailText } from '#/email/layout'

interface TestEmailProps {
  sentAt: Date
}

const sentAtFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
})

/**
 * « Envoyer un email de test » (#677, the admin page #560): proves that
 * Capi's emails leave and arrive.
 */
export function TestEmail({ sentAt }: TestEmailProps) {
  return (
    <EmailLayout
      preview="Les emails de Capi arrivent bien."
      title="Les emails arrivent bien"
      subtitle={`Envoyé depuis Capi le ${sentAtFormat.format(sentAt)}.`}
      footnote="Pense à regarder s’il est arrivé dans les indésirables."
    >
      <EmailText>
        Si tu le lis, les invitations et les liens de mot de passe arriveront
        aussi.
      </EmailText>
    </EmailLayout>
  )
}
