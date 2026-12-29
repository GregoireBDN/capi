import { describe, expect, it } from 'vitest'
import { renderEmail } from '#/email/email.service'
import { NAME_CID, PHONE_CID } from '#/email/invitation-image'
import { LOGO_CID } from '#/email/logo'
import {
  NOTICE_NOTIFICATION_KIND,
  noticeMessage,
  type NoticeFacts,
} from '#/notifications/friend-notices.service'
import { InvitationEmail } from './invitation'
import { NotificationEmail } from './notification'
import { ResetPasswordEmail } from './reset-password'
import { SignInCodeEmail } from './sign-in-code'
import { SignInLockedEmail } from './sign-in-locked'
import { TestEmail } from './test-email'
import { VerifyEmail } from './verify-email'
import { WelcomeEmail } from './welcome'

/**
 * Every template (#677): a plain-text part, its pictures as inline
 * attachments, and no image loaded from a URL (APP_URL is on the tailnet
 * only, Gmail blocks SVG). Add each new template here.
 */
// Fixed, so the snapshots never depend on the machine's APP_URL.
const APP_URL = 'https://capi.exemple.test'
const LINK = `${APP_URL}/chemin?code=abc`
const INSTALL = 'https://testflight.apple.com/join/exemple'

const TEMPLATES = {
  'verify-email': VerifyEmail({ verifyUrl: LINK }),
  'reset-password': ResetPasswordEmail({ resetUrl: LINK }),
  'sign-in-code': SignInCodeEmail({ code: '042917' }),
  'sign-in-locked': SignInLockedEmail({ resetUrl: LINK }),
  invitation: InvitationEmail({
    signUpUrl: LINK,
    installUrl: INSTALL,
    invitedBy: 'Proprio',
    name: 'Ami',
  }),
  // Before TestFlight's public link exists (#1666).
  'invitation-sans-lien': InvitationEmail({
    signUpUrl: LINK,
    invitedBy: 'Proprio',
    name: 'Ami',
  }),
  welcome: WelcomeEmail({ name: 'Ami', appUrl: APP_URL }),
  'test-email': TestEmail({ sentAt: new Date('2026-11-30T18:00:00Z') }),
  notification: NotificationEmail({
    title: 'Résumé du jour',
    lines: ['Budget Courses dépassé', 'Trois opérations à revoir'],
    openUrl: `${APP_URL}/dashboard`,
  }),
  // #580: a friend's request, with its « Ne plus recevoir » link.
  'repayment-request': NotificationEmail({
    title: 'Alex te demande un remboursement',
    lines: ['Restaurant · 19 nov.', 'Brasserie du Marché · 21 nov.'],
    openUrl: `${APP_URL}/owed/00000000-0000-4000-8000-000000000001`,
    unsubscribeUrl: `${APP_URL}/ne-plus-recevoir?u=x&k=repayment_requested&t=y`,
  }),
  // #580: what a linked friend did, in the words the API writes.
  'friend-expenses': friendEmail({
    kind: 'shared_expense_added',
    claims: [
      { title: 'Restaurant', bookedOn: '2026-11-19' },
      { title: 'Courses', bookedOn: '2026-11-21' },
    ],
  }),
  'friend-repaid': friendEmail({
    kind: 'friend_repaid',
    claims: [{ title: 'Cinéma', bookedOn: '2026-11-02', fullyRepaid: true }],
  }),
  'friend-link': friendEmail({ kind: 'link_requested', contactId: null }),
}

function friendEmail(facts: Partial<NoticeFacts> & Pick<NoticeFacts, 'kind'>) {
  const message = noticeMessage({
    name: 'Alex',
    contactId: '00000000-0000-4000-8000-000000000001',
    claims: [],
    ...facts,
  })
  return NotificationEmail({
    title: message.title,
    lines: message.body ? message.body.split('\n') : [],
    openUrl: `${APP_URL}${message.url}`,
    unsubscribeUrl: `${APP_URL}/ne-plus-recevoir?u=x&k=${NOTICE_NOTIFICATION_KIND[facts.kind]}&t=y`,
  })
}

describe.each(Object.entries(TEMPLATES))('%s', (name, element) => {
  it('has a plain-text part', async () => {
    const { text } = await renderEmail(element)
    expect(text.trim().length).toBeGreaterThan(40)
    expect(text).not.toMatch(/<[a-z]/i)
  })

  it('loads no image from a URL', async () => {
    const { html } = await renderEmail(element)
    const sources = [...html.matchAll(/<img[^>]*\ssrc="([^"]*)"/g)].map(
      (match) => match[1],
    )
    const images = name.startsWith('invitation')
      ? [NAME_CID, PHONE_CID]
      : [LOGO_CID]
    expect(sources).toEqual(images.map((cid) => `cid:${cid}`))
    expect(html).not.toMatch(/\.svg/)
    expect(html).not.toMatch(/url\(/)
  })

  it('links only to Capi and TestFlight, never through a tracker', async () => {
    const { html } = await renderEmail(element)
    const hrefs = [...html.matchAll(/<a[^>]*\shref="([^"]*)"/g)].map(
      (match) => match[1],
    )
    for (const href of hrefs) {
      expect(href === INSTALL || href?.startsWith(APP_URL)).toBe(true)
    }
  })

  // #678: the look and the words of every email, reviewed in the diff.
  it('renders as before', async () => {
    const { html, text } = await renderEmail(element)
    expect(text).toMatchSnapshot()
    await expect(html).toMatchFileSnapshot(`__snapshots__/${name}.html`)
  })

  it('never shows an amount', async () => {
    const { text } = await renderEmail(element)
    expect(text).not.toMatch(/€|\d+,\d{2}/)
  })
})
