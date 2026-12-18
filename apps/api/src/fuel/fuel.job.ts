import { Inject, Injectable, Logger } from '@nestjs/common'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { FuelService } from './fuel.service'

/** The run starts this many minutes after midnight, Europe/Paris. */
const FUEL_MONTHS_MINUTES_AFTER_MIDNIGHT = 30
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 25_000

/**
 * The month ends of fuel shares (#963): shortly after midnight (Europe/
 * Paris) and once on boot, each owner's months due (ended and covered by
 * the data) are written in a transaction of their own (`asOwner`). A
 * month waits while the data stops before its end. Started by `main.ts`
 * only. Logs carry counts only; nothing is notified (the owner's rule).
 */
@Injectable()
export class FuelMonthsJob extends TimerJob {
  protected readonly logger = new Logger(FuelMonthsJob.name)
  protected readonly runName = 'Fuel month ends'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FuelService) private readonly fuel: FuelService,
  ) {
    super()
  }

  /** One run over every owner; returns how many months were written. */
  async run(now: Date = new Date()): Promise<number> {
    const written = await sumOverOwners(
      this.database,
      { logger: this.logger, failure: 'Fuel month ends failed' },
      () => this.fuel.writeDueMonths(now),
    )
    if (written > 0) this.logger.log(`Fuel month ends: ${written} written`)
    return written
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(FUEL_MONTHS_MINUTES_AFTER_MIDNIGHT)
  }
}
