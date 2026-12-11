import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { msUntilNextClose } from '#/crypto'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { debtDedupeHash, writeDueContactCharges } from './contact-charges'
import { LinkedService } from './linked/linked.service'
import { OffsetsService } from './offsets.service'
import { writeOwed } from './owed-store'

/** The run starts this many minutes after midnight, Europe/Paris. */
export const CONTACT_CHARGES_MINUTES_AFTER_MIDNIGHT = 15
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
export class ContactChargesJob implements OnModuleDestroy {
  private readonly logger = new Logger(ContactChargesJob.name)
  private readonly offsets: OffsetsService
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(LinkedService) private readonly linked: LinkedService,
  ) {
    this.offsets = new OffsetsService(database, linked)
  }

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

  /** One run over every owner; returns how many debts were written. */
  run(now: Date = new Date()): Promise<number> {
    return outsideOwnerScope(async () => {
      const today = parisToday(now)
      const owners = await this.database.db
        .select({ id: usersTable.id })
        .from(usersTable)
        // The admin account holds no data (#704).
        .where(eq(usersTable.role, 'user'))
        .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
      let written = 0
      for (const { id } of owners) {
        try {
          written += await this.database.asOwner(id, () =>
            this.runForOwner(today, now),
          )
        } catch (error) {
          // One owner's failure never stops the others'.
          this.logger.warn(
            `Monthly charges failed for an owner (${(error as Error).name})`,
          )
        }
      }
      if (written > 0) this.logger.log(`Monthly charges: ${written} written`)
      return written
    })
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

  private schedule(delayMs: number): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.tick(), delayMs)
    this.timer.unref()
  }

  private async tick(): Promise<void> {
    try {
      await this.run()
    } catch (error) {
      this.logger.warn(`Monthly charges run failed (${(error as Error).name})`)
    }
    if (!this.started) return
    this.schedule(
      msUntilNextClose(new Date(), CONTACT_CHARGES_MINUTES_AFTER_MIDNIGHT),
    )
  }
}
