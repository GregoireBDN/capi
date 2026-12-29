import { Inject, Injectable, Logger } from '@nestjs/common'
import { lt } from 'drizzle-orm'
import { FEEDBACK_SETTLED_DAYS } from '@capi/shared/feedback'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { testerFeedbackTable } from '#/database/schema'

/** The run starts this many minutes after midnight, Europe/Paris. */
const FEEDBACK_RETENTION_MINUTES_AFTER_MIDNIGHT = 45
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 50_000
const DAY_MS = 86_400_000

/**
 * A feedback settled for `FEEDBACK_SETTLED_DAYS` goes by itself (#1685),
 * once a day, each sender's as that user. Started by `main.ts` only. Logs a
 * count.
 */
@Injectable()
export class FeedbackRetentionJob extends TimerJob {
  protected readonly logger = new Logger(FeedbackRetentionJob.name)
  protected readonly runName = 'Feedback retention'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    super()
  }

  /** One run; returns how many were removed. */
  async run(now: Date = new Date()): Promise<number> {
    const before = new Date(now.getTime() - FEEDBACK_SETTLED_DAYS * DAY_MS)
    const removed = await sumOverOwners(
      this.database,
      { logger: this.logger, failure: 'Feedback retention failed' },
      async () => {
        const rows = await this.database.db
          .delete(testerFeedbackTable)
          .where(lt(testerFeedbackTable.settledAt, before))
          .returning({ id: testerFeedbackTable.id })
        return rows.length
      },
    )
    if (removed > 0) this.logger.log(`Settled feedback removed: ${removed}`)
    return removed
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(FEEDBACK_RETENTION_MINUTES_AFTER_MIDNIGHT)
  }
}
