import { Inject, Injectable, Logger } from '@nestjs/common'
import { parisToday } from '#/common/calendar'
import { msUntilDailyRun, TimerJob } from '#/common/jobs/timer-job'
import { DatabaseService } from '#/database/database.service'
import { sumOverOwners } from '#/database/each-owner'
import { debtDedupeHash, writeDueContactCharges } from './contact-charges'
import { LinkedService } from './linked/linked.service'
import { OffsetsService } from './offsets.service'
import { writeOwed } from './owed-store'

/** The run starts this many minutes after midnight, Europe/Paris. */
const CONTACT_CHARGES_MINUTES_AFTER_MIDNIGHT = 15
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 20_000

/**
 * The daily run of monthly charges paid by a contact (#1027): shortly after
 * midnight (Europe/Paris) and once on boot, each owner's debts due are
 * written (`writeDueContactCharges`) in a transaction of their own
 * (`asOwner`), then offset when « Toujours compenser » is on. Started by
 * `main.ts` only: specs and scripts never run it. Logs carry counts only.
 */
@Injectable()
export class ContactChargesJob extends TimerJob {
  protected readonly logger = new Logger(ContactChargesJob.name)
  protected readonly runName = 'Monthly charges'
  private readonly offsets: OffsetsService

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(LinkedService) private readonly linked: LinkedService,
  ) {
    super()
    this.offsets = new OffsetsService(database, linked)
  }

  /** One run over every owner; returns how many debts were written. */
  async run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
    const written = await sumOverOwners(
      this.database,
      { logger: this.logger, failure: 'Monthly charges failed' },
      () => this.runForOwner(today, now),
    )
    if (written > 0) this.logger.log(`Monthly charges: ${written} written`)
    return written
  }

  /** The current owner's debts due, offset where they asked for it. */
  runForOwner(today: string, now: Date = new Date()): Promise<number> {
    return writeOwed(this.database, this.linked, async (tx) => {
      const run = await writeDueContactCharges(tx, {
        today,
        dedupeHash: debtDedupeHash,
      })
      await this.offsets.autoOffset(tx, run.contacts, now)
      return run.written
    })
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return msUntilDailyRun(CONTACT_CHARGES_MINUTES_AFTER_MIDNIGHT)
  }
}
