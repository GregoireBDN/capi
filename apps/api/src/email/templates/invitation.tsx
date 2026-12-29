import {
  Body,
  Button,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from '@react-email/components'
import { PHONE_CID } from '#/email/invitation-image'
import { EMAIL_FONT } from '#/email/layout'
import { invitationTokens as t } from '#/email/tokens'

interface InvitationEmailProps {
  signUpUrl: string
  /** TestFlight's public link (`TESTFLIGHT_URL`), once there is one. */
  installUrl?: string
  invitedBy: string | null
  name: string
}

/**
 * The invitation (#546), the one email with a look of its own (#1666, the
 * owner's choice « Tout bleu »): an iPhone with what Capi does coming out of
 * its screen, then two buttons, the app first. Until TestFlight's public link
 * exists, Apple's own email installs it and one button is left.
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
}: InvitationEmailProps) {
  return (
    <Html lang="fr">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
      </Head>
      <Preview>Installe l’app, puis crée ton compte.</Preview>
      <Body style={page}>
        <Container style={container}>
          <Text style={title}>
            {invitedBy
              ? `${name}, ${invitedBy} t’invite`
              : `${name}, voici ton invitation`}
          </Text>
          <Text style={lead}>Capi, ton argent en clair.</Text>
          <Img
            src={`cid:${PHONE_CID}`}
            alt="Capi sur iPhone : ce qu’il te reste, tes courses, tes vacances et tes abonnements"
            width={PHONE_WIDTH}
            style={phone}
          />
          <Section style={buttons}>
            <Buttons signUpUrl={signUpUrl} installUrl={installUrl} />
          </Section>
          <Text style={note}>
            L’invitation marche une fois, pendant 7&nbsp;jours.
            <br />
            Pas pour toi ? Ignore ce mail.
          </Text>
          <Text style={note}>
            Le bouton ne marche pas ? Copie ce lien&nbsp;:{' '}
            <a href={signUpUrl} style={link}>
              {signUpUrl}
            </a>
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

function Buttons({
  signUpUrl,
  installUrl,
}: Pick<InvitationEmailProps, 'signUpUrl' | 'installUrl'>) {
  if (!installUrl) {
    return (
      <>
        <Text style={before}>
          Installe d’abord Capi avec le mail de TestFlight.
        </Text>
        <Button href={signUpUrl} style={first}>
          Créer mon compte
        </Button>
      </>
    )
  }
  return (
    <>
      <Section style={apart}>
        <Button href={installUrl} style={first}>
          1. Installer l’app
        </Button>
      </Section>
      <Section>
        <Button href={signUpUrl} style={second}>
          2. Créer mon compte
        </Button>
      </Section>
    </>
  )
}

const PHONE_WIDTH = 430

const page: React.CSSProperties = {
  backgroundColor: t.page,
  fontFamily: EMAIL_FONT,
  margin: 0,
  padding: '32px 0',
}

const container: React.CSSProperties = {
  margin: '0 auto',
  maxWidth: `${PHONE_WIDTH}px`,
}

const phone: React.CSSProperties = {
  display: 'block',
  height: 'auto',
  maxWidth: '100%',
  width: '100%',
}

const buttons: React.CSSProperties = { padding: '4px 18px 0' }

const title: React.CSSProperties = {
  color: t.foreground,
  fontSize: '36px',
  fontWeight: 700,
  letterSpacing: '-1px',
  lineHeight: 1.1,
  margin: '0 18px 8px',
  textAlign: 'center',
  wordBreak: 'break-word',
}

const lead: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '17px',
  lineHeight: 1.4,
  margin: '0 18px 20px',
  textAlign: 'center',
}

const before: React.CSSProperties = {
  color: t.foreground,
  fontSize: '15px',
  lineHeight: 1.4,
  margin: '4px 0 14px',
  textAlign: 'center',
}

const apart: React.CSSProperties = { paddingBottom: '10px' }

const first: React.CSSProperties = {
  backgroundColor: t.first,
  borderRadius: '17px',
  boxSizing: 'border-box',
  color: t.firstFg,
  display: 'block',
  fontSize: '17px',
  fontWeight: 600,
  padding: '16px 0',
  textAlign: 'center',
  textDecoration: 'none',
  width: '100%',
}

const second: React.CSSProperties = {
  ...first,
  backgroundColor: t.second,
  color: t.foreground,
}

const note: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '13.5px',
  lineHeight: 1.5,
  margin: '18px 18px 0',
  textAlign: 'center',
  wordBreak: 'break-word',
}

const link: React.CSSProperties = { color: t.foreground }
