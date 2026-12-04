import { Link } from '@react-email/components'
import { EmailButton, EmailLayout, EmailText } from '#/email/layout'

const footLink = { color: 'inherit', textDecoration: 'underline' }

interface NotificationEmailProps {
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
  title,
  lines,
  openUrl,
  unsubscribeUrl,
}: NotificationEmailProps) {
  return (
    <EmailLayout
      preview={lines[0] ?? title}
      title={title}
      footnote={
        unsubscribeUrl ? (
          <>
            Tes notifications se règlent dans Capi, Réglages.{' '}
            <Link href={unsubscribeUrl} style={footLink}>
              Ne plus recevoir ces emails
            </Link>
          </>
        ) : (
          'Tes notifications se règlent dans Capi, Réglages.'
        )
      }
    >
      {lines.map((line) => (
        <EmailText key={line}>{line}</EmailText>
      ))}
      <EmailButton href={openUrl} showLink={false}>
        Ouvrir Capi
      </EmailButton>
    </EmailLayout>
  )
}
