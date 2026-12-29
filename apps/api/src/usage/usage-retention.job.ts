import { Inject, Injectable, Logger } from '@nestjs/common'
import { lt } from 'drizzle-orm'
import { USAGE_COUNT_MONTHS, USAGE_NAMED_MONTHS } from '@capi/shared/usage'
import { addMonths, parisToday } from '#/common/calendar'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import {
  usageBlocksTable,
  usageCountsTable,
  usageDaysTable,
} from '#/database/schema'

/** The run starts this many minutes after midnight, Europe/Paris. */
const USAGE_RETENTION_MINUTES_AFTER_MIDNIGHT = 40
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 45_000

/**
 * The testers' counters go by themselves (#1523): once a day, the rows with
 * a name older than `USAGE_NAMED_MONTHS` and the weekly counts older than
 * `USAGE_COUNT_MONTHS` are deleted. Started by `main.ts` only. Logs a count.
 */
@Injectable()
export class UsageRetentionJob extends TimerJob {
  protected readonly logger = new Logger(UsageRetentionJob.name)
  protected readonly runName = 'Usage retention'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    super()
  }

  /** One run; returns how many rows were removed. */
  async run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
    const named = addMonths(today, -USAGE_NAMED_MONTHS)
    const counts = addMonths(today, -USAGE_COUNT_MONTHS)
    const removed = await outsideOwnerScope(async () => {
      const { db } = this.database
      const days = await db
        .delete(usageDaysTable)
        .where(lt(usageDaysTable.day, named))
        .returning({ day: usageDaysTable.day })
      const blocks = await db
        .delete(usageBlocksTable)
        .where(lt(usageBlocksTable.day, named))
        .returning({ day: usageBlocksTable.day })
      const weeks = await db
        .delete(usageCountsTable)
        .where(lt(usageCountsTable.week, counts))
        .returning({ week: usageCountsTable.week })
      return days.length + blocks.length + weeks.length
    })
    if (removed > 0) this.logger.log(`Usage rows removed: ${removed}`)
    return removed
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(USAGE_RETENTION_MINUTES_AFTER_MIDNIGHT)
  }
}
