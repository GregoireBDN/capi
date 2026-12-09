import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common'
import { asc } from 'drizzle-orm'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/database/schema'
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
export class NotificationsJob implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationsJob.name)
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(NotificationsService)
    private readonly notifications: NotificationsService,
    @Inject(AlertsService) private readonly alerts: AlertsService,
  ) {}

  start(): void {
    if (this.started) return
    this.started = true
    this.schedule(BOOT_DELAY_MS)
  }

  onModuleDestroy(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.started = false
  }

  /** One run over every user; returns how many notifications were sent. */
  run(now: Date = new Date()): Promise<number> {
    return outsideOwnerScope(async () => {
      const owners = await this.database.db
        .select({ id: usersTable.id })
        .from(usersTable)
        .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
      let sent = 0
      for (const { id } of owners) {
        try {
          sent += await this.database.asOwner(id, async () => {
            await this.notifications.runInboxes(now)
            await this.notifications.runReminders(now)
            // #725: budget, balance and subscription alerts, when the
            // user's data changed since the last run.
            await this.alerts.run(now)
            return this.notifications.dispatchDue(now)
          })
        } catch (error) {
          // One user's failure never stops the others'.
          this.logger.warn(
            `Notifications failed for a user (${(error as Error).name})`,
          )
        }
      }
      return sent
    })
  }

  private schedule(delayMs: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.tick(), delayMs)
    this.timer.unref()
  }

  private async tick(): Promise<void> {
    try {
      await this.run()
    } catch (error) {
      this.logger.warn(`Notifications run failed (${(error as Error).name})`)
    }
    if (!this.started) return
    // The next minute's start, plus a second.
    this.schedule(60_000 - (Date.now() % 60_000) + 1_000)
  }
}
