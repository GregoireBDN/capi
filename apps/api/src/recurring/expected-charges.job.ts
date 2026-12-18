import { Inject, Injectable, Logger } from '@nestjs/common'
import { parisToday } from '#/common/calendar'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { RecurringService } from './recurring.service'

/** The run starts this many minutes after midnight, Europe/Paris. */
const EXPECTED_CHARGES_MINUTES_AFTER_MIDNIGHT = 10
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 15_000

/**
 * The daily run of expected charges (#661): shortly after midnight
 * (Europe/Paris) and once on boot, each owner's charges due are created
 * (`RecurringService.createExpectedCharges`) in a transaction of their own
 * (`asOwner`). Started by `main.ts` only: specs and scripts never run it.
 * Logs carry counts only.
 */
@Injectable()
export class ExpectedChargesJob extends TimerJob {
  protected readonly logger = new Logger(ExpectedChargesJob.name)
  protected readonly runName = 'Expected charges'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
  ) {
    super()
  }

  /** One run over every owner; returns how many charges were created. */
  run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
    return sumOverOwners(
      this.database,
      { logger: this.logger, failure: 'Expected charges failed' },
      () => this.recurring.createExpectedCharges(today),
    )
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(EXPECTED_CHARGES_MINUTES_AFTER_MIDNIGHT)
  }
}
