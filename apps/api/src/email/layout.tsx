import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components'
import type { ReactNode } from 'react'
import { LOGO_CID } from '#/email/logo'
import { emailTokens as t } from '#/email/tokens'

/**
 * The one Capi email layout (#678, direction chosen by the owner): a pale
 * blue page, the Capi mark above a rounded white card, a short title, one
 * big button. Every template is built from these pieces.
 *
 * Mail apps keep inline styles only, so every colour is inline. Dark mode:
 * Apple Mail reads `prefers-color-scheme` and gets the dark colours below
 * through the `c-*` classes; Gmail ignores media queries and darkens the
 * light colours by itself. The only image is the inline logo (#677).
 */

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"

const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .c-page, .c-page > table > tbody > tr > td { background: ${t.dark.page} !important; }
  .c-card { background: ${t.dark.card} !important; }
  .c-fg { color: ${t.dark.foreground} !important; }
  .c-muted { color: ${t.dark.mutedFg} !important; }
  .c-num { background: ${t.dark.chip} !important; color: ${t.dark.chipFg} !important; }
  .c-link { color: ${t.dark.chipFg} !important; }
}`

interface EmailLayoutProps {
  /** The line mail apps show after the subject. */
  preview: string
  title: string
  subtitle?: ReactNode
  children: ReactNode
  /** Small line under the card (« Pas pour vous ? Ignorez ce message. »). */
  footnote?: ReactNode
}

export function EmailLayout({
  preview,
  title,
  subtitle,
  children,
  footnote,
}: EmailLayoutProps) {
  return (
    <Html lang="fr">
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{DARK_CSS}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body className="c-page" style={page}>
        <Container style={container}>
          <Section style={logoRow}>
            <Img
              src={`cid:${LOGO_CID}`}
              alt="Capi"
              width={52}
              height={52}
              style={logo}
            />
          </Section>
          <Section className="c-card" style={card}>
            <Text className="c-fg" style={h1}>
              {title}
            </Text>
            {subtitle ? (
              <Text className="c-muted" style={sub}>
                {subtitle}
              </Text>
            ) : null}
            {children}
          </Section>
          {footnote ? (
            <Text className="c-muted" style={foot}>
              {footnote}
            </Text>
          ) : null}
        </Container>
      </Body>
    </Html>
  )
}

/** A short paragraph in the card. */
export function EmailText({ children }: { children: ReactNode }) {
  return (
    <Text className="c-fg" style={paragraph}>
      {children}
    </Text>
  )
}

/** Numbered steps: what to do, in order, a few words each. */
export function EmailSteps({
  steps,
  start = 1,
}: {
  steps: ReactNode[]
  /** The first one's number, for steps told apart by their buttons. */
  start?: number
}) {
  return (
    <Section style={stepsBlock}>
      {steps.map((step, index) => (
        <Row key={index} style={stepRow}>
          <Column style={numCell}>
            <div className="c-num" style={num}>
              {start + index}
            </div>
          </Column>
          <Column>
            <Text className="c-fg" style={stepText}>
              {step}
            </Text>
          </Column>
        </Row>
      ))}
    </Section>
  )
}

/**
 * The one big button, the line under it (how long the link lasts), and the
 * raw link for mail apps where the button does nothing.
 */
export function EmailButton({
  href,
  children,
  note,
  showLink = true,
  apart = false,
}: {
  href: string
  children: ReactNode
  note?: ReactNode
  showLink?: boolean
  /** Another step follows: room under the button. */
  apart?: boolean
}) {
  return (
    <Section style={apart ? buttonApart : undefined}>
      <Button href={href} style={button}>
        {children}
      </Button>
      {note ? (
        <Text className="c-muted" style={buttonNote}>
          {note}
        </Text>
      ) : null}
      {showLink ? (
        <Text className="c-muted" style={rawLink}>
          Le bouton ne marche pas ? Copiez ce lien :{' '}
          <a href={href} className="c-link" style={link}>
            {href}
          </a>
        </Text>
      ) : null}
    </Section>
  )
}

const page: React.CSSProperties = {
  backgroundColor: t.page,
  fontFamily: FONT,
  margin: 0,
  padding: '28px 12px',
}

const container: React.CSSProperties = {
  maxWidth: '460px',
  margin: '0 auto',
}

const logoRow: React.CSSProperties = {
  paddingBottom: '18px',
  textAlign: 'center',
}

const logo: React.CSSProperties = {
  display: 'block',
  margin: '0 auto',
}

const card: React.CSSProperties = {
  backgroundColor: t.card,
  borderRadius: '24px',
  padding: '30px 26px',
}

const h1: React.CSSProperties = {
  color: t.foreground,
  fontSize: '24px',
  fontWeight: 700,
  letterSpacing: '-0.3px',
  lineHeight: 1.25,
  margin: '0 0 6px',
  textAlign: 'center',
}

const sub: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '15px',
  lineHeight: 1.5,
  margin: '0 0 24px',
  textAlign: 'center',
}

const paragraph: React.CSSProperties = {
  color: t.foreground,
  fontSize: '15px',
  lineHeight: 1.6,
  margin: '0 0 20px',
  textAlign: 'center',
}

const stepsBlock: React.CSSProperties = {
  margin: '0 0 14px',
}

const stepRow: React.CSSProperties = {
  marginBottom: '12px',
}

const numCell: React.CSSProperties = {
  verticalAlign: 'top',
  width: '40px',
}

const num: React.CSSProperties = {
  backgroundColor: t.chip,
  borderRadius: '999px',
  color: t.primary,
  fontSize: '14px',
  fontWeight: 700,
  height: '28px',
  lineHeight: '28px',
  textAlign: 'center',
  width: '28px',
}

const stepText: React.CSSProperties = {
  color: t.foreground,
  fontSize: '15px',
  lineHeight: '28px',
  margin: 0,
}

const button: React.CSSProperties = {
  backgroundColor: t.primary,
  borderRadius: '14px',
  boxSizing: 'border-box',
  color: t.primaryFg,
  display: 'block',
  fontSize: '17px',
  fontWeight: 600,
  padding: '16px 0',
  textAlign: 'center',
  textDecoration: 'none',
  width: '100%',
}

const buttonApart: React.CSSProperties = {
  paddingBottom: '28px',
}

const buttonNote: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '13px',
  margin: '12px 0 0',
  textAlign: 'center',
}

const rawLink: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '12px',
  lineHeight: 1.5,
  margin: '20px 0 0',
  textAlign: 'center',
  wordBreak: 'break-all',
}

const link: React.CSSProperties = {
  color: t.primary,
}

const foot: React.CSSProperties = {
  color: t.footFg,
  fontSize: '12px',
  lineHeight: 1.5,
  margin: '18px 0 0',
  textAlign: 'center',
}
