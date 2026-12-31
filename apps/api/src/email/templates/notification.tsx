import { Link } from '@react-email/components'
import {
  EmailButton,
  EmailNote,
  EmailSentence,
  type EmailExpense,
} from '#/email/layout'

const stopLink = { color: 'inherit', textDecoration: 'underline' }

/** What a notification may be about: its blue word. */
const SUBJECTS = {
  owed: 'Remboursements',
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
  /** Said in giant letters. */
  sentence: string
  /** The expenses it is about, between friends. */
  expenses?: EmailExpense[]
  /** Under it: the digest's titles, or a line that helps. */
  lines: string[]
  /** The page to open, a full URL. */
  openUrl: string
  /** « Ne plus recevoir » for this kind (#580), never for security. */
  unsubscribeUrl?: string
}

/**
 * A notification sent by email (#721): one short sentence, never an amount;
 * the detail opens in Capi, after sign-in. Each kind but security ones
 * carries its « Ne plus recevoir » link (#580).
 */
export function NotificationEmail({
  about,
  sentence,
  expenses,
  lines,
  openUrl,
  unsubscribeUrl,
}: NotificationEmailProps) {
  return (
    <EmailSentence
      preview={sentence}
      eyebrow={SUBJECTS[about]}
      sentence={sentence}
      expenses={expenses}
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
