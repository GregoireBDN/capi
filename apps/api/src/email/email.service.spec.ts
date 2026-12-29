import { Logger } from '@nestjs/common'
import type { SendMailOptions } from 'nodemailer'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest'
import { env } from '#/config/env'
import {
  EmailService,
  fromAddress,
  fromDomain,
  fromHeader,
  SEND_ATTEMPTS,
} from './email.service'
import { NAME_CID, PHONE_CID } from './invitation-image'
import { LOGO_CID } from './logo'
import { EmailSendError } from './smtp-errors'

/**
 * The one sending path (#677): HTML and plain text, the logo attached
 * inline, the sender and its domain, retries on transient failures only,
 * and logs that never carry the recipient, the link or the body.
 * Nodemailer is mocked: nothing leaves the machine.
 */

const transport = vi.hoisted(() => ({
  sendMail: vi.fn(),
  verify: vi.fn(),
}))

vi.mock('nodemailer', () => ({ createTransport: () => transport }))

const TO = 'ami.fictif@exemple.test'
const LINK = 'http://localhost:3000/reset-password?jeton=lien-fictif'

function smtpError(code: string, responseCode?: number) {
  // Real SMTP errors quote the recipient in their message and response.
  return Object.assign(new Error(`550 <${TO}>: rejected ${LINK}`), {
    code,
    responseCode,
    response: `550 5.1.1 <${TO}> unknown`,
  })
}

describe('EmailService', () => {
  let service: EmailService
  let logs: string[]

  beforeEach(() => {
    transport.sendMail.mockReset().mockResolvedValue({})
    service = new EmailService()
    service.retryDelaysMs = [0, 0]
    logs = []
    for (const level of ['log', 'warn', 'error', 'debug', 'verbose'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((...args) => {
        logs.push(args.map(String).join(' '))
      })
    }
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  function sent(): SendMailOptions {
    return transport.sendMail.mock.calls[0]![0] as SendMailOptions
  }

  it('sends HTML and a plain-text part, with the logo inline', async () => {
    await expect(service.sendPasswordReset(TO, LINK)).resolves.toBeUndefined()
    const mail = sent()
    expect(mail.to).toBe(TO)
    expect(mail.html).toContain(`cid:${LOGO_CID}`)
    expect(mail.text).toContain('Choisissez-en un nouveau')
    expect(mail.text).toContain(LINK)
    expect(mail.text).not.toContain('<')
    expect(mail.attachments).toEqual([
      expect.objectContaining({ cid: LOGO_CID, contentType: 'image/png' }),
    ])
    expect(mail.from).toEqual({ name: 'Capi', address: 'noreply@capi.app' })
    expect(mail.messageId).toMatch(/^<[0-9a-f-]{36}@capi\.app>$/)
    expect(mail.date).toBeInstanceOf(Date)
  })

  it('attaches the invitation its own pictures, not the logo', async () => {
    await service.sendInvitation(TO, LINK, { invitedBy: 'Alex', name: 'Ami' })
    const mail = sent()
    expect(mail.subject).toBe('Alex t’invite sur Capi')
    expect(mail.attachments?.map(({ cid }) => cid)).toEqual([
      NAME_CID,
      PHONE_CID,
    ])
  })

  it('invites a tester to the beta test while TestFlight installs the app', async () => {
    const before = env.TESTFLIGHT_URL
    onTestFinished(() => {
      env.TESTFLIGHT_URL = before
    })
    env.TESTFLIGHT_URL = 'https://testflight.apple.com/join/exemple'
    await service.sendInvitation(TO, LINK, { invitedBy: 'Alex', name: 'Ami' })
    const mail = sent()
    expect(mail.subject).toBe('Invitation à essayer Capi')
    expect(mail.text).toContain('testflight.apple.com/join/exemple')
    expect(mail.text).toContain('Alex')
  })

  it('tries again on a transient failure, then sends', async () => {
    transport.sendMail
      .mockRejectedValueOnce(smtpError('ECONNECTION'))
      .mockRejectedValueOnce(smtpError('EENVELOPE', 451))
      .mockResolvedValueOnce({})
    await expect(service.sendTest(TO)).resolves.toBe('sent')
    expect(transport.sendMail).toHaveBeenCalledTimes(3)
  })

  it('gives up after 3 tries with the error class only', async () => {
    transport.sendMail.mockRejectedValue(smtpError('ECONNECTION'))
    const error = await service
      .sendEmailVerification(TO, LINK)
      .catch((e: unknown) => e)
    expect(error).toBeInstanceOf(EmailSendError)
    expect(error).toMatchObject({
      kind: 'verification',
      errorClass: 'ECONNECTION',
      attempts: SEND_ATTEMPTS,
    })
    expect(transport.sendMail).toHaveBeenCalledTimes(SEND_ATTEMPTS)
    expect(String((error as Error).message)).not.toContain(TO)
  })

  it('does not retry a permanent failure', async () => {
    transport.sendMail.mockRejectedValue(smtpError('EAUTH', 535))
    await expect(service.sendTest(TO)).rejects.toMatchObject({
      errorClass: 'EAUTH 535',
      attempts: 1,
    })
    expect(transport.sendMail).toHaveBeenCalledTimes(1)
  })

  it('never logs the recipient, the link or the body', async () => {
    transport.sendMail
      .mockRejectedValueOnce(smtpError('ETIMEDOUT'))
      .mockRejectedValueOnce(smtpError('ECONNECTION'))
      .mockRejectedValueOnce(smtpError('ESOCKET'))
    await service.sendPasswordReset(TO, LINK).catch(() => undefined)
    transport.sendMail.mockRejectedValueOnce(smtpError('EENVELOPE', 550))
    await service.sendEmailVerification(TO, LINK).catch(() => undefined)
    expect(logs.length).toBeGreaterThanOrEqual(4)
    for (const line of logs) {
      expect(line).not.toContain(TO)
      expect(line).not.toContain('exemple.test')
      expect(line).not.toContain('jeton')
      expect(line).not.toContain('lien-fictif')
      expect(line).not.toContain('Réinitialisation')
    }
    expect(logs.join('\n')).toContain(
      'password-reset email: try 1 of 3 failed (ETIMEDOUT)',
    )
  })
})

describe('sender', () => {
  it('reads the address and its domain', () => {
    expect(fromAddress('noreply@capi.app')).toBe('noreply@capi.app')
    expect(fromAddress('Capi <capi@gbodin.cloud>')).toBe('capi@gbodin.cloud')
    expect(fromDomain('Capi <capi@gbodin.cloud>')).toBe('gbodin.cloud')
  })

  it('names the sender Capi unless EMAIL_FROM names one', () => {
    expect(fromHeader('capi@gbodin.cloud')).toEqual({
      name: 'Capi',
      address: 'capi@gbodin.cloud',
    })
    expect(fromHeader('Mon Capi <capi@gbodin.cloud>')).toBe(
      'Mon Capi <capi@gbodin.cloud>',
    )
  })
})
