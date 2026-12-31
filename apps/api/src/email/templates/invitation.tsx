import {
  AppSoon,
  EmailButton,
  EmailLayout,
  EmailNote,
  EmailPhone,
} from '#/email/layout'
import { emailTokens as t } from '#/email/tokens'

interface InvitationEmailProps {
  signUpUrl: string
  /** TestFlight's public link (`TESTFLIGHT_URL`), once there is one. */
  installUrl?: string
  invitedBy: string | null
  name: string
  /** A friend of the owner's, who tries Capi for him. */
  tester: boolean
}

/**
 * The invitation (#546), whose look every email took (#1666, chosen by the
 * owner): on white, an iPhone with what Capi does coming out of its blue
 * screen, at 9:41 like Apple's, then the buttons.
 *
 * A tester reads the owner's own sentence, signed; anyone else, who invites
 * them. Until the app can be installed (`installUrl`) the account is made on
 * the website, and the app is only said to be coming; then the app is first.
 *
 * Nothing tracks it: no pixel, no redirect; the link goes straight to the
 * sign-up page, its code in the fragment, and opens in the iPhone app when it
 * is installed.
 */
export function InvitationEmail({
  signUpUrl,
  installUrl,
  invitedBy,
  name,
  tester,
}: InvitationEmailProps) {
  const lead = tester
    ? 'J’aimerais ton avis sur mon app.'
    : invitedBy
      ? `${invitedBy} t’invite sur Capi.`
      : 'Capi, ton argent en clair.'
  return (
    <EmailLayout
      light
      tall
      preview={lead}
      eyebrow="Invitation"
      title={name}
      lead={
        <>
          {lead}
          {tester && invitedBy ? (
            <>
              <br />
              <span style={signature}>{invitedBy}</span>
            </>
          ) : null}
        </>
      }
      hero={<EmailPhone />}
    >
      {installUrl ? (
        <>
          <EmailButton href={installUrl}>1. Installer l’app</EmailButton>
          <EmailButton href={signUpUrl} pale>
            2. Créer mon compte
          </EmailButton>
        </>
      ) : (
        <>
          <EmailButton href={signUpUrl}>
            Créer mon compte sur le site
          </EmailButton>
          <AppSoon />
        </>
      )}
      <EmailNote>Ton lien marche 7&nbsp;jours.</EmailNote>
    </EmailLayout>
  )
}

const signature: React.CSSProperties = { color: t.foreground, fontWeight: 600 }
