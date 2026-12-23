import { Inject, Injectable, Logger } from '@nestjs/common'
import { msUntilNextMinute, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { AlertsService } from './alerts/alerts.service'
import { NotificationsService } from './notifications.service'

/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 20_000

/**
 * The notifications' clock (#721): every minute, for each user in a
 * transaction of their own (`asOwner`), what others asked of them (#580) and
 * the reminders whose time has come and the alerts of new data (#725) are
 * queued and what is due is sent. Started by `main.ts` only: specs and
 * scripts never run it. Logs carry counts only.
 */
@Injectable()
export class NotificationsJob extends TimerJob {
  protected readonly logger = new Logger(NotificationsJob.name)
  protected readonly runName = 'Notifications'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
    @Inject(AlertsService) private readonly alerts: AlertsService,
  ) {
    super()
  }

  /** One run over every user; returns how many notifications were sent. */
  run(now: Date = new Date()): Promise<number> {
    return sumOverOwners(
      this.database,
      // The admin account gets its security notices too.
      { logger: this.logger, failure: 'Notifications failed', withAdmin: true },
      async () => {
        await this.step('inboxes', () => this.notifications.runInboxes(now))
        await this.step('reminders', () => this.notifications.runReminders(now))
        // #725: budget, balance and subscription alerts, when the
        // user's data changed since the last run.
        await this.step('alerts', () => this.alerts.run(now))
        return this.notifications.dispatchDue(now)
      },
    )
  }

  /** In a savepoint of its own: one that fails leaves the others running. */
  private async step(name: string, run: () => Promise<unknown>) {
    try {
      await this.database.db.transaction(run)
    } catch (error) {
      this.logger.warn(`Notification ${name} failed (${(error as Error).name})`)
    }
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilNextMinute()
  }
}
