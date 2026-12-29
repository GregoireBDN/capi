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
import { emailTokens, invitationTokens as t } from '#/email/tokens'

interface InvitationEmailProps {
  signUpUrl: string
  /** TestFlight's public link (`TESTFLIGHT_URL`), once there is one. */
  installUrl?: string
  invitedBy: string | null
  name: string
}

/**
 * The invitation (#546), the one email with a look of its own (#1666, chosen
 * by the owner): on white, an iPhone with what Capi does coming out of its
 * blue screen, at 9:41 like Apple's, then the buttons.
 *
 * While the app is installed through TestFlight (`installUrl`), whoever is
 * invited is a tester: the beta test's words, the app first. Without it, one
 * person invites another and one button is left.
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
  const words = installUrl ? testerWords(name) : friendWords(name, invitedBy)
  return (
    <Html lang="fr">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{words.preview}</Preview>
      <Body style={page}>
        <Container style={container}>
          {installUrl ? (
            <Text style={pillRow}>
              <span style={pill}>Ton invitation au bêta-test</span>
            </Text>
          ) : null}
          <Text style={title}>{words.title}</Text>
          <Text style={lead}>{words.lead}</Text>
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

const testerWords = (name: string) => ({
  preview: 'Installe l’app, puis crée ton compte.',
  title: `${name}, essaie Capi avant tout le monde`,
  lead: 'Installe l’app et dis-nous tout.',
})

const friendWords = (name: string, invitedBy: string | null) => ({
  preview: 'Crée ton compte en deux minutes.',
  title: invitedBy
    ? `${name}, ${invitedBy} t’invite`
    : `${name}, voici ton invitation`,
  lead: 'Capi, ton argent en clair.',
})

function Buttons({
  signUpUrl,
  installUrl,
}: Pick<InvitationEmailProps, 'signUpUrl' | 'installUrl'>) {
  if (!installUrl) {
    return (
      <Button href={signUpUrl} style={first}>
        Créer mon compte
      </Button>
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

const buttons: React.CSSProperties = { padding: '22px 18px 0' }

const pillRow: React.CSSProperties = {
  margin: '0 18px 14px',
  textAlign: 'center',
}

const pill: React.CSSProperties = {
  backgroundColor: t.pale,
  borderRadius: '999px',
  color: t.paleFg,
  display: 'inline-block',
  fontSize: '15px',
  fontWeight: 600,
  lineHeight: '20px',
  padding: '7px 16px',
}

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

const apart: React.CSSProperties = { paddingBottom: '10px' }

const first: React.CSSProperties = {
  backgroundColor: emailTokens.primary,
  borderRadius: '17px',
  boxSizing: 'border-box',
  color: emailTokens.primaryFg,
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
  backgroundColor: t.pale,
  color: t.paleFg,
}

const note: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '13.5px',
  lineHeight: 1.5,
  margin: '18px 18px 0',
  textAlign: 'center',
  wordBreak: 'break-word',
}

const link: React.CSSProperties = { color: t.paleFg }
