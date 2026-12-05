/**
 * Every email template rendered with synthetic data (#678), to look at them
 * in a browser without sending anything: `pnpm --filter @capi/api
 * email:preview` writes `email-previews/*.html` (git-ignored) and an
 * `index.html` listing them. The logo, sent as an inline attachment, is
 * shown here from a data URL. Never the `react-email` CLI.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderEmail } from './email.service'
import { LOGO_CID, LOGO_PNG_BASE64 } from './logo'
import {
  NOTICE_NOTIFICATION_KIND,
  noticeMessage,
  type NoticeFacts,
} from '#/notifications/friend-notices.service'
import { InvitationEmail } from './templates/invitation'
import { NotificationEmail } from './templates/notification'
import { ResetPasswordEmail } from './templates/reset-password'
import { SignInLockedEmail } from './templates/sign-in-locked'
import { TestEmail } from './templates/test-email'
import { VerifyEmail } from './templates/verify-email'
import { WelcomeEmail } from './templates/welcome'

const APP = 'https://capi.exemple.test'

export const EMAIL_PREVIEWS = {
  invitation: InvitationEmail({
    signUpUrl: `${APP}/inscription#code=exemple`,
    invitedBy: 'Alex',
    name: 'Camille',
  }),
  bienvenue: WelcomeEmail({ name: 'Camille', appUrl: APP }),
  verification: VerifyEmail({ verifyUrl: `${APP}/verify-email?token=exemple` }),
  'mot-de-passe': ResetPasswordEmail({
    resetUrl: `${APP}/reset-password?token=exemple`,
  }),
  'compte-bloque': SignInLockedEmail({
    resetUrl: `${APP}/reset-password?token=exemple`,
  }),
  test: TestEmail({ sentAt: new Date('2026-12-04T09:00:00Z') }),
  'demande-remboursement': NotificationEmail({
    title: 'Alex te demande un remboursement',
    lines: ['Restaurant · 19 nov.', 'Brasserie du Marché · 21 nov.'],
    openUrl: `${APP}/owed/exemple`,
    unsubscribeUrl: `${APP}/ne-plus-recevoir?u=exemple&k=repayment_requested&t=exemple`,
  }),
  // #580: what a linked friend did, in the words the API writes.
  'ami-lien-demande': friendEmail({ kind: 'link_requested', contactId: null }),
  'ami-lien-accepte': friendEmail({ kind: 'link_accepted' }),
  'ami-a-rejoint-capi': friendEmail({ kind: 'invitation_accepted' }),
  'ami-depenses-ajoutees': friendEmail({
    kind: 'shared_expense_added',
    claims: [
      { title: 'Restaurant', bookedOn: '2026-11-19' },
      { title: 'Courses', bookedOn: '2026-11-21' },
    ],
  }),
  'ami-depense-contestee': friendEmail({
    kind: 'shared_expense_disputed',
    claims: [{ title: 'Taxi', bookedOn: '2026-11-12' }],
  }),
  'ami-rembourse': friendEmail({
    kind: 'friend_repaid',
    claims: [{ title: 'Cinéma', bookedOn: '2026-11-02', fullyRepaid: true }],
  }),
  'ami-rembourse-partie': friendEmail({
    kind: 'friend_repaid',
    claims: [{ title: 'Dîner', bookedOn: '2026-11-14', fullyRepaid: false }],
  }),
  'ami-budget-invitation': friendEmail({ kind: 'shared_budget_invited' }),
  'ami-budget-rejoint': friendEmail({ kind: 'shared_budget_joined' }),
  'ami-budget-quitte': friendEmail({ kind: 'shared_budget_left' }),
}

function friendEmail(facts: Partial<NoticeFacts> & Pick<NoticeFacts, 'kind'>) {
  const message = noticeMessage({
    name: 'Alex',
    contactId: 'exemple',
    claims: [],
    ...facts,
  })
  return NotificationEmail({
    title: message.title,
    lines: message.body ? message.body.split('\n') : [],
    openUrl: `${APP}${message.url}`,
    unsubscribeUrl: `${APP}/ne-plus-recevoir?u=exemple&k=${NOTICE_NOTIFICATION_KIND[facts.kind]}&t=exemple`,
  })
}

async function main() {
  const dir = join(process.cwd(), 'email-previews')
  mkdirSync(dir, { recursive: true })
  for (const [name, element] of Object.entries(EMAIL_PREVIEWS)) {
    const { html, text } = await renderEmail(element)
    writeFileSync(
      join(dir, `${name}.html`),
      html.replaceAll(
        `cid:${LOGO_CID}`,
        `data:image/png;base64,${LOGO_PNG_BASE64}`,
      ),
    )
    writeFileSync(join(dir, `${name}.txt`), text)
  }
  const links = Object.keys(EMAIL_PREVIEWS)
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

void main()
