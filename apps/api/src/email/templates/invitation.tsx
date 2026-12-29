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
import { NAME_CID, PHONE_CID } from '#/email/invitation-image'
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
 * invited is a tester, a friend of the owner's: his own sentence, signed,
 * the app first. Without it, one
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
  const words = installUrl ? testerWords(invitedBy) : friendWords(invitedBy)
  return (
    <Html lang="fr">
      <Head>
        <meta name="color-scheme" content="light" />
        <meta name="supported-color-schemes" content="light" />
      </Head>
      <Preview>{words.lead}</Preview>
      <Body style={page}>
        <Container style={container}>
          <Img src={`cid:${NAME_CID}`} alt="Capi" height={44} style={brand} />
          <Text style={eyebrow}>Invitation</Text>
          <Text style={title}>{name}</Text>
          <Text style={lead}>
            {words.lead}
            {words.signature ? (
              <>
                <br />
                <span style={signature}>{words.signature}</span>
              </>
            ) : null}
          </Text>
          <Img
            src={`cid:${PHONE_CID}`}
            alt="Capi sur iPhone : ce qu’il te reste, tes courses, tes vacances et tes abonnements"
            width={PHONE_WIDTH}
            style={phone}
          />
          <Section style={buttons}>
            <Buttons signUpUrl={signUpUrl} installUrl={installUrl} />
          </Section>
          <Text style={note}>Ton lien marche 7&nbsp;jours.</Text>
        </Container>
      </Body>
    </Html>
  )
}

/** The owner to his friends: one sentence, signed. */
const testerWords = (invitedBy: string | null) => ({
  lead: 'J’aimerais ton avis sur mon app.',
  signature: invitedBy,
})

const friendWords = (invitedBy: string | null) => ({
  lead: invitedBy
    ? `${invitedBy} t’invite sur Capi.`
    : 'Capi, ton argent en clair.',
  signature: null,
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

const signature: React.CSSProperties = { color: t.foreground, fontWeight: 600 }

const phone: React.CSSProperties = {
  display: 'block',
  height: 'auto',
  maxWidth: '100%',
  width: '100%',
}

const buttons: React.CSSProperties = { padding: '22px 18px 0' }

const brand: React.CSSProperties = { display: 'block', margin: '0 auto 24px' }

const eyebrow: React.CSSProperties = {
  color: emailTokens.primary,
  fontSize: '19px',
  fontWeight: 600,
  lineHeight: 1.3,
  margin: '0 18px 2px',
  textAlign: 'center',
}

const title: React.CSSProperties = {
  color: t.foreground,
  fontSize: '50px',
  fontWeight: 700,
  letterSpacing: '-2px',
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
