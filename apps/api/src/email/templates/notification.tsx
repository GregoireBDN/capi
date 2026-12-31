import { Link } from '@react-email/components'
import { EmailButton, EmailNote, EmailSentence } from '#/email/layout'

const stopLink = { color: 'inherit', textDecoration: 'underline' }

/** What a notification may be about: its blue word. */
const SUBJECTS = {
  bill: 'Dépenses partagées',
  friends: 'Tes amis',
  shared: 'Budget partagé',
  budget: 'Budget',
  subscription: 'Abonnements',
  reminder: 'Rappel',
  growth: 'Placements',
  security: 'Sécurité',
  digest: 'Aujourd’hui',
} as const

export type NotificationSubject = keyof typeof SUBJECTS

interface NotificationEmailProps {
  about: NotificationSubject
  title: string
  /** The digest's titles, or the notification's one line. */
  lines: string[]
  /** The page to open, a full URL. */
  openUrl: string
  /** « Ne plus recevoir » for this kind (#580), never for security. */
  unsubscribeUrl?: string
}

/**
 * A notification sent by email (#721): the same short text as the phone's,
 * never an amount; the detail opens in Capi, after sign-in. Each kind but
 * security ones carries its « Ne plus recevoir » link (#580).
 */
export function NotificationEmail({
  about,
  title,
  lines,
  openUrl,
  unsubscribeUrl,
}: NotificationEmailProps) {
  return (
    <EmailSentence
      preview={lines[0] ?? title}
      eyebrow={SUBJECTS[about]}
      sentence={title}
      lines={lines}
    >
      <EmailButton href={openUrl}>Ouvrir Capi</EmailButton>
      <EmailNote start>
        Tes notifications se règlent dans Capi, Réglages.
        {unsubscribeUrl ? (
          <>
            <br />
            <Link href={unsubscribeUrl} style={stopLink}>
              Ne plus recevoir ces emails
            </Link>
          </>
        ) : null}
      </EmailNote>
    </EmailSentence>
  )
}
