import { randomUUID } from 'node:crypto'
import { Injectable, Logger } from '@nestjs/common'
import { render } from '@react-email/render'
import * as nodemailer from 'nodemailer'
import type { ReactElement } from 'react'
import { env } from '#/config/env'
import { inlineAttachments } from './inline-images'
import {
  EmailSendError,
  isTransientSmtpError,
  smtpErrorClass,
  withTimeout,
} from './smtp-errors'
import { InvitationEmail } from './templates/invitation'
import { SignInCodeEmail } from './templates/sign-in-code'
import { ResetPasswordEmail } from './templates/reset-password'
import { SignInLockedEmail } from './templates/sign-in-locked'
import { TestEmail } from './templates/test-email'
import { VerifyEmail } from './templates/verify-email'
import { WelcomeEmail } from './templates/welcome'

/**
 * What an email is, for the logs: a fixed word, never the recipient, the
 * link or the body (Privacy rules).
 */
export type EmailKind =
  | 'verification'
  | 'password-reset'
  | 'sign-in-locked'
  | 'invitation'
  | 'welcome'
  | 'test'
  | 'notification'
  | 'sign-in-code'

/** One email: its subject and its React Email template. */
export interface EmailTemplate {
  subject: string
  element: ReactElement
}

export type SendResult = 'sent' | 'skipped'

/** The address part of `EMAIL_FROM` (`a@b`, or `Name <a@b>`). */
export function fromAddress(from: string): string {
  return from.match(/<([^>]+)>/)?.[1]?.trim() ?? from.trim()
}

/** The domain of `EMAIL_FROM`, for `Message-ID`. */
export function fromDomain(from: string): string {
  return fromAddress(from).split('@').pop() || 'localhost'
}

/** `Capi <EMAIL_FROM>`, unless `EMAIL_FROM` already names its sender. */
export function fromHeader(
  from: string,
): string | nodemailer.SendMailOptions['from'] {
  return from.includes('<') ? from : { name: 'Capi', address: from.trim() }
}

/** The email's HTML and its plain-text part, from one template. */
export async function renderEmail(
  element: ReactElement,
): Promise<{ html: string; text: string }> {
  const [html, text] = await Promise.all([
    render(element),
    render(element, { plainText: true }),
  ])
  return { html, text }
}

/** Tries per email, and the waits between them (#677). */
export const SEND_ATTEMPTS = 3
const RETRY_DELAYS_MS = [1_000, 4_000]
/** `/api/health` must answer quickly even when SMTP hangs. */
const VERIFY_TIMEOUT_MS = 5_000

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name)

  /** Waits between tries; specs set it to zeros. */
  retryDelaysMs: readonly number[] = RETRY_DELAYS_MS

  /**
   * `null` when SMTP is not configured (production without `SMTP_HOST`): emails
   * are then skipped instead of failing the request that triggers them (e.g.
   * the owner's sign-up), and the health check leaves SMTP out.
   */
  private readonly transporter = env.SMTP_HOST
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER
          ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
          : undefined,
        // Nodemailer waits up to two minutes by default: a request that
        // sends an email would hang that long on a dead server.
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
      })
    : null

  /** Whether SMTP is configured, i.e. emails are actually sent. */
  get enabled(): boolean {
    return this.transporter !== null
  }

  /** The sender's address (`EMAIL_FROM`), shown to the admin. */
  get from(): string {
    return fromAddress(env.EMAIL_FROM)
  }

  /**
   * Verify the SMTP connection/credentials without sending mail, within 5
   * seconds. Used by the health check, which reports a failure without
   * failing (#677).
   */
  async verifyConnection(): Promise<void> {
    if (!this.transporter) throw new Error('SMTP is not configured')
    await withTimeout(this.transporter.verify(), VERIFY_TIMEOUT_MS)
  }

  /**
   * The one way out for every email (#677): HTML and plain text, its
   * pictures attached inline, `From: Capi <EMAIL_FROM>`, `Reply-To` when set, a
   * `Message-ID` on the sender's domain. Transient failures are tried again
   * (3 tries in all); then an `EmailSendError` naming the kind and the error
   * class only. Logs never carry the recipient, the link or the body.
   */
  async sendMail(
    kind: EmailKind,
    to: string,
    template: EmailTemplate,
  ): Promise<SendResult> {
    if (!this.transporter) {
      this.logger.warn(
        `SMTP is not configured (SMTP_HOST): ${kind} email not sent`,
      )
      return 'skipped'
    }
    const { html, text } = await renderEmail(template.element)
    const message: nodemailer.SendMailOptions = {
      from: fromHeader(env.EMAIL_FROM),
      to,
      ...(env.EMAIL_REPLY_TO ? { replyTo: env.EMAIL_REPLY_TO } : {}),
      subject: template.subject,
      html,
      text,
      date: new Date(),
      messageId: `<${randomUUID()}@${fromDomain(env.EMAIL_FROM)}>`,
      attachments: inlineAttachments(html),
    }

    for (let attempt = 1; ; attempt++) {
      try {
        await this.transporter.sendMail(message)
        if (attempt > 1) this.logger.log(`${kind} email sent on try ${attempt}`)
        return 'sent'
      } catch (error) {
        const errorClass = smtpErrorClass(error)
        const again = attempt < SEND_ATTEMPTS && isTransientSmtpError(error)
        this.logger.warn(
          `${kind} email: try ${attempt} of ${SEND_ATTEMPTS} failed (${errorClass})${again ? ', trying again' : ''}`,
        )
        if (!again) throw new EmailSendError(kind, errorClass, attempt)
        await sleep(this.retryDelaysMs[attempt - 1] ?? 0)
      }
    }
  }

  async sendEmailVerification(to: string, verifyUrl: string): Promise<void> {
    await this.sendMail('verification', to, {
      subject: 'Confirme ton adresse email',
      element: VerifyEmail({ verifyUrl }),
    })
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    await this.sendMail('password-reset', to, {
      subject: 'Ton nouveau mot de passe Capi',
      element: ResetPasswordEmail({ resetUrl }),
    })
  }

  /** Password sign-in locked after too many attempts (#565). */
  async sendSignInLocked(to: string, resetUrl: string): Promise<void> {
    await this.sendMail('sign-in-locked', to, {
      subject: 'Ton compte Capi est bloqué 15 min',
      element: SignInLockedEmail({ resetUrl }),
    })
  }

  /** The admin's test email (#677, its screen in the admin page #560). */
  sendTest(to: string): Promise<SendResult> {
    return this.sendMail('test', to, {
      subject: 'Email de test de Capi',
      element: TestEmail({ sentAt: new Date() }),
    })
  }

  /** The invitation link (#546): no tracking pixel, no redirect, the link as is. */
  async sendInvitation(
    to: string,
    signUpUrl: string,
    invitation: { invitedBy: string | null; name: string; tester: boolean },
  ): Promise<void> {
    await this.sendMail('invitation', to, {
      subject: invitationSubject(invitation),
      element: InvitationEmail({
        ...invitation,
        signUpUrl,
        installUrl: env.TESTFLIGHT_URL,
      }),
    })
  }

  /** The second step of a password sign-in (#566). */
  async sendSignInCode(to: string, code: string): Promise<void> {
    await this.sendMail('sign-in-code', to, {
      subject: `${code} est ton code Capi`,
      element: SignInCodeEmail({ code }),
    })
  }

  /** Once an invited friend's account is created (#678). */
  async sendWelcome(to: string, name: string): Promise<void> {
    await this.sendMail('welcome', to, {
      subject: 'Bienvenue sur Capi',
      element: WelcomeEmail({
        name,
        appUrl: env.APP_URL,
        installUrl: env.TESTFLIGHT_URL,
      }),
    })
  }
}

/** The owner asks a tester to try Capi (#1666); anyone else is invited. */
function invitationSubject({
  invitedBy,
  tester,
}: {
  invitedBy: string | null
  tester: boolean
}): string {
  if (tester) return 'Invitation à essayer Capi'
  return invitedBy
    ? `${invitedBy} t’invite sur Capi`
    : 'Ton invitation sur Capi'
}

function sleep(ms: number): Promise<void> {
  return ms > 0
    ? new Promise((resolve) => setTimeout(resolve, ms))
    : Promise.resolve()
}
