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
import type { ReactNode } from 'react'
import { PHONE_CID } from '#/email/invitation-image'
import { emailTokens as t } from '#/email/tokens'

/**
 * The one Capi email layout, the invitation's look for every email (the
 * owner, 2026-12-31): a white page, one blue word, a big title, one sentence,
 * one striking thing, then the button. The striking thing is type, never a
 * drawing (he refused both drawn and 3D objects): a giant word, digits or
 * button, another one in each email. Only the invitation has its iPhone.
 *
 * Mail apps keep inline styles only, so every colour is inline. Dark mode:
 * Apple Mail reads `prefers-color-scheme` and gets the dark colours below
 * through the `c-*` classes; Gmail ignores media queries and darkens the
 * light colours by itself. The invitation stays white.
 */

const FONT =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"

const COLUMN = 430

/** A first name fits in 50px; a title of a few words does not. */
const SHORT_TITLE = 12

/** « 2 remboursements à lier »: the number has its own line, as the word nearly fills one. */
const COUNT_THEN_LONG_WORD = /^(\d+) (\S{12,}.*)$/

const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .c-page, .c-page > table > tbody > tr > td { background: ${t.dark.page} !important; }
  .c-fg { color: ${t.dark.foreground} !important; }
  .c-muted { color: ${t.dark.mutedFg} !important; }
  .c-accent { color: ${t.dark.accent} !important; }
  .c-quiet, .c-plate { background: ${t.dark.quiet} !important; }
}`

/** The giant words fit a 360px mail; the smallest phones get smaller ones. */
const NARROW_CSS = `
@media (max-width: 350px) {
  .mail-huge { font-size: 96px !important; }
  .mail-code { font-size: 70px !important; }
  .mail-sentence { font-size: 36px !important; }
}`

/**
 * On a computer: the same column, centred and larger. The iPhone is too tall
 * for its buttons to show under it, so they come before it (`order`; a mail
 * app that does not read it keeps the phone's order). The widest word stays
 * under 480px, as a webmail answers `@media` with its window's width, not its
 * reading pane's.
 */
const CENTRED_CSS = `
@media (min-width: 760px) {
  .mail { max-width: 680px !important; padding: 40px 0 !important; }
  .mail p { text-align: center !important; }
  .mail-eyebrow { font-size: 22px !important; }
  .mail-name { font-size: 64px !important; }
  .mail-title { font-size: 44px !important; }
  .mail-lead { font-size: 21px !important; }
  .mail-sentence { font-size: 64px !important; letter-spacing: -3px !important; margin-bottom: 24px !important; }
  .mail-huge { font-size: 168px !important; letter-spacing: -9px !important; }
  .mail-code { font-size: 136px !important; letter-spacing: -5px !important; }
  .mail-hero { max-width: 560px !important; margin: 0 auto !important; }
  .mail-actions { max-width: 416px !important; margin: 0 auto !important; }
  .mail-expense { font-size: 30px !important; }
  .mail-picture { display: flex !important; flex-direction: column !important; }
  .mail-picture .mail-hero { order: 3 !important; margin-top: 32px !important; }
}`

interface EmailLayoutProps {
  /** The line mail apps show after the subject. */
  preview: string
  /** The blue word over the title: what the email is about. */
  eyebrow: string
  title: string
  /** One sentence under the title. */
  lead?: ReactNode
  /** The striking thing. */
  hero: ReactNode
  /** The buttons, then the small print. */
  children?: ReactNode
  /** White in dark mode too, with its picture: the invitation. */
  light?: boolean
}

export function EmailLayout({
  preview,
  eyebrow,
  title,
  lead,
  hero,
  children,
  light = false,
}: EmailLayoutProps) {
  const short = title.length <= SHORT_TITLE
  return (
    <EmailPage preview={preview} light={light}>
      <Section className="mail-words">
        <Text style={eyebrowText} className="c-accent mail-eyebrow">
          {eyebrow}
        </Text>
        <Text
          style={short ? nameText : titleText}
          className={short ? 'c-fg mail-name' : 'c-fg mail-title'}
        >
          {title}
        </Text>
        {lead ? (
          <Text style={leadText} className="c-muted mail-lead">
            {lead}
          </Text>
        ) : null}
      </Section>
      {hero}
      <Section style={actions} className="mail-actions">
        {children}
      </Section>
    </EmailPage>
  )
}

/** A shared expense: its title over its day, « 19 novembre ». */
export interface EmailExpense {
  name: string
  day: string
}

interface EmailSentenceProps {
  preview: string
  eyebrow: string
  /** Said in giant letters. */
  sentence: string
  expenses?: EmailExpense[]
  lines: string[]
  children: ReactNode
}

/** A notification: its sentence is the striking thing, so nothing else is. */
export function EmailSentence({
  preview,
  eyebrow,
  sentence,
  expenses = [],
  lines,
  children,
}: EmailSentenceProps) {
  const [, count, words = sentence] = COUNT_THEN_LONG_WORD.exec(sentence) ?? []
  return (
    <EmailPage preview={preview}>
      <Section className="mail-words">
        <Text
          style={{ ...eyebrowText, ...left }}
          className="c-accent mail-eyebrow"
        >
          {eyebrow}
        </Text>
        <Text style={sentenceText} className="c-fg mail-sentence">
          {count ? (
            <>
              {count}
              <br />
            </>
          ) : null}
          <Dotted>{words.replace(/ à (\S+)$/, ' à\u00a0$1')}</Dotted>
        </Text>
        {expenses.map(({ name, day }) => (
          <Text
            key={`${name} ${day}`}
            style={expenseText}
            className="c-fg mail-expense"
          >
            {name}
            <br />
            <span style={expenseDay} className="c-muted">
              {day}
            </span>
          </Text>
        ))}
        {lines.map((line) => (
          <Text key={line} style={lineText} className="c-muted mail-lead">
            {line}
          </Text>
        ))}
      </Section>
      <Section style={actions} className="mail-actions">
        {children}
      </Section>
    </EmailPage>
  )
}

function EmailPage({
  preview,
  light = false,
  children,
}: {
  preview: string
  light?: boolean
  children: ReactNode
}) {
  const scheme = light ? 'light' : 'light dark'
  return (
    <Html lang="fr">
      <Head>
        <meta name="color-scheme" content={scheme} />
        <meta name="supported-color-schemes" content={scheme} />
        <style>{(light ? '' : DARK_CSS) + NARROW_CSS + CENTRED_CSS}</style>
      </Head>
      <Preview>{preview}</Preview>
      <Body className="c-page" style={page}>
        <Container style={container} className="mail">
          <div className={light ? 'mail-picture' : undefined}>{children}</div>
        </Container>
      </Body>
    </Html>
  )
}

/** Ends on the blue dot of Capi's « i », unless it asks or exclaims. */
function Dotted({ children }: { children: string }) {
  const words = children.replace(/\.$/, '')
  return (
    <>
      {words}
      {/[?!…]$/.test(words) ? null : (
        <span style={blue} className="c-accent">
          .
        </span>
      )}
    </>
  )
}

/** One or two giant words, a line each: « Prêt. »; `size` in px, to fill it. */
export function EmailHuge({
  lines,
  size = 112,
}: {
  lines: [string, ...string[]]
  size?: number
}) {
  const last = lines.length - 1
  return (
    <Section className="mail-hero">
      <Text
        style={{ ...hugeText, fontSize: `${size}px` }}
        className="c-fg mail-huge"
      >
        {lines.map((line, i) =>
          i === last ? (
            <Dotted key={line}>{line}</Dotted>
          ) : (
            <span key={line}>
              {line}
              <br />
            </span>
          ),
        )}
      </Text>
    </Section>
  )
}

/** The button itself in giant: the answer to the title's question. */
export function EmailHugeButton({
  href,
  children,
}: {
  href: string
  children: string
}) {
  return (
    <Section style={plateBlock} className="mail-hero">
      <Button href={href} style={hugeButton} className="mail-huge">
        {children}
      </Button>
    </Section>
  )
}

/** A time left, white on black like a timer. */
export function EmailTimer({ children }: { children: string }) {
  return (
    <Section style={plateBlock} className="mail-hero">
      <div style={plate} className="c-plate">
        <Text style={timerText} className="mail-huge">
          {children}
        </Text>
      </div>
    </Section>
  )
}

/**
 * The sign-in code, giant: text in one piece, so that one tap copies it and a
 * phone offers it by itself.
 */
export function EmailCode({ code }: { code: string }) {
  return (
    <Section className="mail-hero">
      <Text style={codeText} className="c-accent mail-code">
        {code}
      </Text>
    </Section>
  )
}

/** The invitation's iPhone, the only picture: a PNG attached to the email. */
export function EmailPhone() {
  return (
    <Img
      src={`cid:${PHONE_CID}`}
      alt="Capi sur iPhone : ce qu’il te reste, tes courses, tes vacances et tes abonnements"
      width={COLUMN}
      style={phone}
      className="mail-hero"
    />
  )
}

/** The one thing to do; `pale` for the second of two. */
export function EmailButton({
  href,
  children,
  pale = false,
}: {
  href: string
  children: ReactNode
  pale?: boolean
}) {
  return (
    <Section style={apart}>
      <Button href={href} style={pale ? paleButton : button}>
        {children}
      </Button>
    </Section>
  )
}

/**
 * In the place of « Installer l'app » while nobody can install it: no link,
 * so nothing to tap for nothing. `TESTFLIGHT_URL` brings the button.
 */
export function AppSoon() {
  return (
    <Section style={apart}>
      <Text style={soon} className="c-quiet c-muted">
        L’app iPhone arrive bientôt
      </Text>
    </Section>
  )
}

/** The small print under the buttons. */
export function EmailNote({
  children,
  start = false,
}: {
  children: ReactNode
  /** From the left on a phone too, under a sentence that is. */
  start?: boolean
}) {
  return (
    <Text
      style={start ? { ...note, ...left } : note}
      className="c-muted mail-note"
    >
      {children}
    </Text>
  )
}

const page: React.CSSProperties = {
  backgroundColor: t.page,
  fontFamily: FONT,
  margin: 0,
  padding: '32px 0',
}

const container: React.CSSProperties = {
  margin: '0 auto',
  maxWidth: `${COLUMN}px`,
}

const eyebrowText: React.CSSProperties = {
  color: t.primary,
  fontSize: '19px',
  fontWeight: 600,
  lineHeight: 1.3,
  margin: '0 18px 2px',
  textAlign: 'center',
}

const nameText: React.CSSProperties = {
  color: t.foreground,
  fontSize: '50px',
  fontWeight: 700,
  letterSpacing: '-2px',
  lineHeight: 1.1,
  margin: '0 18px 8px',
  textAlign: 'center',
  wordBreak: 'break-word',
}

const titleText: React.CSSProperties = {
  ...nameText,
  fontSize: '34px',
  letterSpacing: '-1.2px',
  lineHeight: 1.12,
}

const leadText: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '17px',
  lineHeight: 1.4,
  margin: '0 18px 20px',
  textAlign: 'center',
  textWrap: 'balance',
}

const left: React.CSSProperties = { textAlign: 'left' }

const blue: React.CSSProperties = { color: t.primary }

const sentenceText: React.CSSProperties = {
  color: t.foreground,
  fontSize: '42px',
  fontWeight: 800,
  letterSpacing: '-2px',
  lineHeight: 1.04,
  margin: '6px 18px 14px',
  textWrap: 'balance',
  wordBreak: 'break-word',
}

const expenseText: React.CSSProperties = {
  color: t.foreground,
  fontSize: '25px',
  fontWeight: 500,
  letterSpacing: '-0.4px',
  lineHeight: 1.3,
  margin: '0 18px 12px',
  wordBreak: 'break-word',
}

const expenseDay: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '18px',
  fontWeight: 400,
  letterSpacing: 0,
}

const lineText: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '17px',
  lineHeight: 1.5,
  margin: '0 18px',
}

const hugeText: React.CSSProperties = {
  color: t.foreground,
  fontSize: '112px',
  fontWeight: 800,
  letterSpacing: '-6px',
  lineHeight: 0.95,
  margin: 0,
  padding: '10px 0 14px',
  textAlign: 'center',
  whiteSpace: 'nowrap',
}

const plateBlock: React.CSSProperties = { padding: '6px 18px 0' }

const hugeButton: React.CSSProperties = {
  ...hugeText,
  backgroundColor: t.primary,
  borderRadius: '34px',
  boxSizing: 'border-box',
  color: t.primaryFg,
  display: 'block',
  fontSize: '136px',
  padding: '30px 0 38px',
  textDecoration: 'none',
  width: '100%',
}

const plate: React.CSSProperties = {
  backgroundColor: t.foreground,
  borderRadius: '34px',
}

const timerText: React.CSSProperties = {
  ...hugeText,
  color: t.primaryFg,
  fontSize: '106px',
  letterSpacing: '-5px',
  padding: '36px 0 42px',
}

const codeText: React.CSSProperties = {
  ...hugeText,
  color: t.primary,
  fontSize: '84px',
  letterSpacing: '-3px',
}

const phone: React.CSSProperties = {
  display: 'block',
  height: 'auto',
  maxWidth: '100%',
  width: '100%',
}

const actions: React.CSSProperties = { padding: '22px 18px 0' }

const apart: React.CSSProperties = { paddingBottom: '10px' }

const button: React.CSSProperties = {
  backgroundColor: t.primary,
  borderRadius: '17px',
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

const paleButton: React.CSSProperties = {
  ...button,
  backgroundColor: t.pale,
  color: t.paleFg,
}

const soon: React.CSSProperties = {
  backgroundColor: t.quiet,
  borderRadius: '17px',
  color: t.mutedFg,
  fontSize: '16px',
  fontWeight: 500,
  lineHeight: 1.3,
  margin: 0,
  padding: '16px 0',
  textAlign: 'center',
}

const note: React.CSSProperties = {
  color: t.mutedFg,
  fontSize: '13.5px',
  lineHeight: 1.5,
  margin: '8px 0 0',
  textAlign: 'center',
  wordBreak: 'break-word',
}
