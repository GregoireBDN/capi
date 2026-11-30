import { Injectable } from '@nestjs/common'
import { HealthIndicatorResult, HealthIndicatorService } from '@nestjs/terminus'
import { EmailService } from '#/email/email.service'
import { smtpErrorClass } from '#/email/smtp-errors'

/**
 * Verifies the SMTP connection/credentials so a broken mail pipeline shows on
 * `/health`. It never fails the check (#677): `/health` gates container
 * health and deploy rollbacks, and a mail outage must not roll back a deploy.
 * A failure is reported as `{ status: 'up', state: 'degraded', error: <class> }`
 * (Terminus knows only up and down), with the error class only, never its
 * message (it may quote an address).
 */
@Injectable()
export class SmtpHealthIndicator {
  constructor(
    private readonly healthIndicatorService: HealthIndicatorService,
    private readonly emailService: EmailService,
  ) {}

  /** False when SMTP is not configured: the health check then skips it. */
  get enabled(): boolean {
    return this.emailService.enabled
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    const indicator = this.healthIndicatorService.check(key)
    try {
      await this.emailService.verifyConnection()
      return indicator.up()
    } catch (error) {
      return indicator.up({ state: 'degraded', error: smtpErrorClass(error) })
    }
  }
}
