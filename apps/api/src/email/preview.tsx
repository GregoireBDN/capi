/**
 * Every email template rendered with synthetic data (#678), to look at them
 * in a browser without sending anything: `pnpm --filter @capi/api
 * email:preview` (`src/email-preview.ts`) writes `email-previews/*.html` (git-ignored) and an
 * `index.html` listing them. The pictures, sent as inline
 * attachments, are shown here from data URLs. Never the `react-email` CLI.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactElement } from 'react'
import { renderEmail } from './email.service'
import { withDataUrls } from './inline-images'
import { InvitationEmail } from './templates/invitation'
import { NotificationEmail } from './templates/notification'
import { ResetPasswordEmail } from './templates/reset-password'
import { SignInCodeEmail } from './templates/sign-in-code'
import { SignInLockedEmail } from './templates/sign-in-locked'
import { TestEmail } from './templates/test-email'
import { VerifyEmail } from './templates/verify-email'
import { WelcomeEmail } from './templates/welcome'

const APP = 'https://capi.exemple.test'

const INVITATION = {
  signUpUrl: `${APP}/inscription#code=exemple`,
  invitedBy: 'Alex',
  name: 'Camille',
}

const EMAIL_PREVIEWS = {
  invitation: InvitationEmail({ ...INVITATION, tester: true }),
  // Once TestFlight's public link is set.
  'invitation-avec-app': InvitationEmail({
    ...INVITATION,
    tester: true,
    installUrl: 'https://testflight.apple.com/join/exemple',
  }),
  'invitation-ami': InvitationEmail({ ...INVITATION, tester: false }),
  bienvenue: WelcomeEmail({ name: 'Camille', appUrl: APP }),
  verification: VerifyEmail({ verifyUrl: `${APP}/verify-email?token=exemple` }),
  'mot-de-passe': ResetPasswordEmail({
    resetUrl: `${APP}/reset-password?token=exemple`,
  }),
  'compte-bloque': SignInLockedEmail({
    resetUrl: `${APP}/reset-password?token=exemple`,
  }),
  code: SignInCodeEmail({ code: '042917' }),
  test: TestEmail({ sentAt: new Date('2026-12-04T09:00:00Z') }),
  'demande-remboursement': NotificationEmail({
    about: 'bill',
    title: 'Alex te demande un remboursement',
    lines: ['Restaurant · 19 nov.', 'Brasserie du Marché · 21 nov.'],
    openUrl: `${APP}/owed/exemple`,
    unsubscribeUrl: `${APP}/ne-plus-recevoir?u=exemple&k=repayment_requested&t=exemple`,
  }),
}

/**
 * Writes every email of `EMAIL_PREVIEWS` and `more` (the notices of #580,
 * given by notifications, #1151) to `email-previews/`.
 */
export async function writeEmailPreviews(
  more: Readonly<Record<string, ReactElement>> = {},
): Promise<void> {
  const previews = { ...EMAIL_PREVIEWS, ...more }
  const dir = join(process.cwd(), 'email-previews')
  mkdirSync(dir, { recursive: true })
  for (const [name, element] of Object.entries(previews)) {
    const { html, text } = await renderEmail(element)
    writeFileSync(join(dir, `${name}.html`), withDataUrls(html))
    writeFileSync(join(dir, `${name}.txt`), text)
  }
  const links = Object.keys(previews)
    .map(
      (n) =>
        `<li><a href="${n}.html">${n}</a> · <a href="${n}.txt">texte</a></li>`,
    )
    .join('')
  writeFileSync(
    join(dir, 'index.html'),
    `<!doctype html><meta charset="utf-8"><title>Emails Capi</title><ul>${links}</ul>`,
  )
  process.stderr.write(`Emails written to ${dir}\n`)
}
