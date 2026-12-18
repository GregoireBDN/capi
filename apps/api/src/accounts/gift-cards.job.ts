import { Inject, Injectable, Logger } from '@nestjs/common'
import { parisToday } from '#/common/calendar'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { closeExpiredGiftCards } from './gift-cards'

/** The run starts this many minutes after midnight, Europe/Paris. */
const GIFT_CARDS_MINUTES_AFTER_MIDNIGHT = 5
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 30_000

/**
 * Expired gift cards (#941): shortly after midnight (Europe/Paris) and once
 * on boot, each owner's open cards past their last day are closed, what is
 * left written off (`closeExpiredGiftCards`), in a transaction of their own
 * (`asOwner`). Started by `main.ts` only. Logs carry counts only.
 */
@Injectable()
export class GiftCardsJob extends TimerJob {
  protected readonly logger = new Logger(GiftCardsJob.name)
  protected readonly runName = 'Expired gift cards'

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
  ) {
    super()
  }

  /** One run over every owner; returns how many cards were closed. */
  async run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
    const closed = await sumOverOwners(
      this.database,
      { logger: this.logger, failure: 'Expired gift cards failed' },
      () => closeExpiredGiftCards(this.database.db, today),
    )
    if (closed > 0) this.logger.log(`Expired gift cards: ${closed} closed`)
    return closed
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(GIFT_CARDS_MINUTES_AFTER_MIDNIGHT)
  }
}
