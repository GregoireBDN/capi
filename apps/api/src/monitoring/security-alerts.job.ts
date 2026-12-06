import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import { env } from '#/config/env'
import {
  AlertCooldown,
  type AlertChannel,
  buildSecurityAlert,
  sendSecurityAlert,
} from './security-alerts'
import {
  SECURITY_SIGNAL_KINDS,
  type SecuritySignalKind,
  type SecuritySignals,
  securitySignals,
  WINDOW_MINUTES,
} from './security-signals'

const MINUTE_MS = 60_000

/** `kind=count` for every kind counted, for a log line (counts only). */
export function countsLine(window: Record<SecuritySignalKind, number>): string {
  return SECURITY_SIGNAL_KINDS.filter((kind) => window[kind] > 0)
    .map((kind) => `${kind}=${window[kind]}`)
    .join(' ')
}

/**
 * The security monitoring's clock (#570): every minute, the last
 * {@link WINDOW_MINUTES} minutes' counts are checked against their
 * thresholds, and what passed one is sent to the owner's phone (ntfy) and
 * logged. Every {@link WINDOW_MINUTES} minutes the counts are logged too,
 * when any is not zero, so the journal keeps the history (90 days, #760).
 * Started by `main.ts` only: specs and scripts never run it.
 */
@Injectable()
export class SecurityAlertsJob implements OnModuleDestroy {
  private readonly logger = new Logger(SecurityAlertsJob.name)
  private readonly cooldown = new AlertCooldown()
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    private readonly signals: SecuritySignals = securitySignals,
    private readonly channel: AlertChannel = {
      url: env.SECURITY_ALERT_URL,
      token: env.SECURITY_ALERT_TOKEN,
    },
    private readonly host: string = new URL(env.APP_URL).host,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  start(): void {
    if (this.started) return
    this.started = true
    if (!this.channel.url)
      this.logger.warn(
        'Security alerts go to the logs only (SECURITY_ALERT_URL unset)',
      )
    this.schedule()
  }

  onModuleDestroy(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.started = false
  }

  /** One check; whether an alert was sent to the phone. */
  async run(now = Date.now()): Promise<boolean> {
    const window = this.signals.window(now)
    const minute = Math.floor(now / MINUTE_MS)
    if (minute % WINDOW_MINUTES === 0) {
      const line = countsLine(window)
      if (line)
        this.logger.log(`Security counts (${WINDOW_MINUTES} min): ${line}`)
    }
    const due = this.cooldown.due(window, now)
    if (due.length === 0) return false
    this.logger.warn(
      `Security alert: ${due.map((kind) => `${kind}=${window[kind]}`).join(' ')}`,
    )
    try {
      return await sendSecurityAlert(
        buildSecurityAlert(this.host, window, due),
        this.channel,
        this.fetchImpl,
      )
    } catch (error) {
      this.logger.error(
        `Security alert not delivered (${(error as Error).message})`,
      )
      return false
    }
  }

  private schedule(): void {
    if (this.timer) clearTimeout(this.timer)
    // The next minute's start, plus a second.
    this.timer = setTimeout(
      () => void this.tick(),
      MINUTE_MS - (Date.now() % MINUTE_MS) + 1_000,
    )
    this.timer.unref()
  }

  private async tick(): Promise<void> {
    try {
      await this.run()
    } catch (error) {
      this.logger.warn(`Security check failed (${(error as Error).name})`)
    }
    if (this.started) this.schedule()
  }
}
