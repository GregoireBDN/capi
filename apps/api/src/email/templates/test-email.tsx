import {
  Body,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from '@react-email/components'
import { LOGO_CID } from '#/email/logo'
import { emailTokens as t } from '#/email/tokens'

interface TestEmailProps {
  sentAt: Date
}

const sentAtFormat = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
})

/**
 * Réglages › Emails › « Envoyer un email de test » (#677): proves that
 * Capi's emails leave and arrive. Its look follows the others until #678.
 */
export function TestEmail({ sentAt }: TestEmailProps) {
  return (
    <Html lang="fr">
      <Head />
      <Preview>Les emails de Capi arrivent bien.</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={card}>
            <Img
              src={`cid:${LOGO_CID}`}
              alt="Capi"
              width={36}
              height={36}
              style={logo}
            />
            <Heading style={h1}>Les emails arrivent bien</Heading>
            <Text style={paragraph}>
              Cet email de test a été envoyé depuis les réglages de Capi le{' '}
              {sentAtFormat.format(sentAt)}. Si tu le lis, les invitations et
              les liens de mot de passe arriveront aussi.
            </Text>
            <Text style={small}>
              Pense à regarder s&apos;il est arrivé dans les indésirables.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}

const body: React.CSSProperties = {
  backgroundColor: t.background,
  fontFamily: "'Helvetica Neue', Helvetica, Arial, sans-serif",
  margin: 0,
  padding: '40px 0',
}

const container: React.CSSProperties = {
  maxWidth: '520px',
  margin: '0 auto',
}

const card: React.CSSProperties = {
  backgroundColor: t.card,
  borderRadius: t.radius,
  padding: '36px 40px',
  textAlign: 'center',
}

const logo: React.CSSProperties = {
  display: 'block',
  margin: '0 auto 20px',
}

const h1: React.CSSProperties = {
  color: t.foreground,
  fontSize: '22px',
  fontWeight: '700',
  lineHeight: '1.3',
  margin: '0 0 16px',
}

const paragraph: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '15px',
  lineHeight: '1.7',
  margin: '0 0 14px',
}

const small: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '13px',
  lineHeight: '1.6',
  margin: 0,
}
