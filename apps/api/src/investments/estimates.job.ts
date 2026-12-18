import { Inject, Injectable, Logger } from '@nestjs/common'
import { parisToday } from '#/common/calendar'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { refreshEstimates } from './estimates'

/** The run starts this many minutes after midnight, Europe/Paris. */
const ESTIMATES_MINUTES_AFTER_MIDNIGHT = 25
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 40_000

/**
 * Estimated month-end values (#939): shortly after midnight (Europe/Paris)
 * and once on boot, each owner's estimates are written again
 * (`refreshEstimates`) in a transaction of their own (`asOwner`), so a month
 * end gets its estimate the day after it, and a linked transfer or a new
 * price counts by the next morning. Started by `main.ts` only. Logs carry
 * counts only.
 */
@Injectable()
export class InvestmentEstimatesJob extends TimerJob {
  protected readonly logger = new Logger(InvestmentEstimatesJob.name)
  protected readonly runName = 'Estimated values'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    super()
  }

  /** One run over every owner; returns how many estimates were written. */
  async run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
    const written = await sumOverOwners(
      this.database,
      { logger: this.logger, failure: 'Estimated values failed' },
      () => refreshEstimates(this.database.db, today),
    )
    if (written > 0) this.logger.log(`Estimated values: ${written} written`)
    return written
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(ESTIMATES_MINUTES_AFTER_MIDNIGHT)
  }
}
