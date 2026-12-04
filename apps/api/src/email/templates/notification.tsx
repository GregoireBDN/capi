import { EmailButton, EmailLayout, EmailText } from '#/email/layout'

interface NotificationEmailProps {
  title: string
  /** The digest's titles, or the notification's one line. */
  lines: string[]
  /** The page to open, a full URL. */
  openUrl: string
}

/**
 * A notification sent by email (#721): the same short text as the phone's,
 * never an amount; the detail opens in Capi, after sign-in. The « Ne plus
 * recevoir » link comes with the settings (#722, #580).
 */
export function NotificationEmail({
  title,
  lines,
  openUrl,
}: NotificationEmailProps) {
  return (
    <EmailLayout
      preview={lines[0] ?? title}
      title={title}
      footnote="Tes notifications se règlent dans Capi, Réglages."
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
