import { describe, expect, it } from 'vitest'
import { renderEmail } from '#/email/email.service'
import { LOGO_CID } from '#/email/logo'
import { InvitationEmail } from './invitation'
import { ResetPasswordEmail } from './reset-password'
import { TestEmail } from './test-email'
import { VerifyEmail } from './verify-email'

/**
 * Every template (#677): a plain-text part, the logo as an inline
 * attachment, and no image loaded from a URL (APP_URL is on the tailnet
 * only, Gmail blocks SVG). Add each new template here.
 */
const APP_URL = process.env['APP_URL'] ?? 'http://localhost:3000'
const LINK = `${APP_URL}/chemin?code=abc`

const TEMPLATES = {
  'verify-email': VerifyEmail({ verifyUrl: LINK }),
  'reset-password': ResetPasswordEmail({ resetUrl: LINK }),
  invitation: InvitationEmail({
    signUpUrl: LINK,
    invitedBy: 'Proprio',
    name: 'Ami',
  }),
  'test-email': TestEmail({ sentAt: new Date('2026-11-30T18:00:00Z') }),
}

describe.each(Object.entries(TEMPLATES))('%s', (_, element) => {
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
    expect(sources).toEqual([`cid:${LOGO_CID}`])
    expect(html).not.toMatch(/\.svg/)
    expect(html).not.toMatch(/url\(/)
  })

  it('links only to Capi, never through a tracker', async () => {
    const { html } = await renderEmail(element)
    const hrefs = [...html.matchAll(/<a[^>]*\shref="([^"]*)"/g)].map(
      (match) => match[1],
    )
    for (const href of hrefs) {
      expect(href.startsWith(APP_URL)).toBe(true)
    }
  })
})
