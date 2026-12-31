import { EmailHuge, EmailLayout, EmailNote } from '#/email/layout'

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
      eyebrow="Test"
      title="Les emails arrivent"
      lead={`Envoyé le ${sentAtFormat.format(sentAt)}.`}
      hero={<EmailHuge lines={['Reçu']} size={128} />}
    >
      <EmailNote>Regarde s’il est arrivé dans les indésirables.</EmailNote>
    </EmailLayout>
  )
}
