import { Link } from '@react-email/components'
import type { EmailExpense } from '#/email/bill'
import { EmailButton, EmailNote, EmailSentence } from '#/email/layout'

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
  /** The shared expenses it is about, between friends, and their sum. */
  expenses?: EmailExpense[]
  total?: string
  /** Under it: the digest's titles, or a line that helps. */
  lines: string[]
  /** The page to open, a full URL. */
  openUrl: string
  /** For a friend without the app, once anyone can install it. */
  installUrl?: string
  /** « Ne plus recevoir » for this kind (#580), never for security. */
  unsubscribeUrl?: string
}

/**
 * A notification sent by email (#721): one short sentence, and between
 * friends the expenses in full, so that it reads without opening Capi;
 * the detail opens in Capi, after sign-in. Each kind but security ones
 * carries its « Ne plus recevoir » link (#580).
 */
export function NotificationEmail({
  about,
  sentence,
  expenses,
  total,
  lines,
  openUrl,
  installUrl,
  unsubscribeUrl,
}: NotificationEmailProps) {
  return (
    <EmailSentence
      preview={sentence}
      eyebrow={SUBJECTS[about]}
      sentence={sentence}
      expenses={expenses}
      total={total}
      lines={lines}
    >
      <EmailButton href={openUrl}>Ouvrir Capi</EmailButton>
      {installUrl ? (
        <EmailButton href={installUrl} pale>
          Installer l’app
        </EmailButton>
      ) : null}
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
