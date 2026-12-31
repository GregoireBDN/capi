import { Inject, Injectable, Logger } from '@nestjs/common'
import { lt } from 'drizzle-orm'
import { ANNOUNCEMENT_KEPT_DAYS } from '@capi/shared/announcements'
import { addDays, parisToday } from '#/common/calendar'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { announcementsTable } from '#/database/schema'

/** The run starts this many minutes after midnight, Europe/Paris. */
const MINUTES_AFTER_MIDNIGHT = 50
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 55_000

/**
 * A message goes by itself, with who saw it, `ANNOUNCEMENT_KEPT_DAYS` after
 * its last day (#1850). Started by `main.ts` only. Logs a count.
 */
@Injectable()
export class AnnouncementRetentionJob extends TimerJob {
  protected readonly logger = new Logger(AnnouncementRetentionJob.name)
  protected readonly runName = 'Message retention'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    super()
  }

  /** One run; returns how many messages were removed. */
  async run(now: Date = new Date()): Promise<number> {
    const oldest = addDays(parisToday(now), -ANNOUNCEMENT_KEPT_DAYS)
    const removed = await outsideOwnerScope(() =>
      this.database.db
        .delete(announcementsTable)
        .where(lt(announcementsTable.endsOn, oldest))
        .returning({ id: announcementsTable.id }),
    )
    if (removed.length > 0)
      this.logger.log(`Messages removed: ${removed.length}`)
    return removed.length
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(MINUTES_AFTER_MIDNIGHT)
  }
}
