import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { msUntilNextClose } from '#/crypto'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { FuelService } from './fuel.service'

/** The run starts this many minutes after midnight, Europe/Paris. */
export const FUEL_MONTHS_MINUTES_AFTER_MIDNIGHT = 30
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
export class FuelMonthsJob implements OnModuleDestroy {
  private readonly logger = new Logger(FuelMonthsJob.name)
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(FuelService) private readonly fuel: FuelService,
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

  /** One run over every owner; returns how many months were written. */
  run(now: Date = new Date()): Promise<number> {
    return outsideOwnerScope(async () => {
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
            this.fuel.writeDueMonths(now),
          )
        } catch (error) {
          // One owner's failure never stops the others'.
          this.logger.warn(
            `Fuel month ends failed for an owner (${(error as Error).name})`,
          )
        }
      }
      if (written > 0) this.logger.log(`Fuel month ends: ${written} written`)
      return written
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
      this.logger.warn(`Fuel month ends run failed (${(error as Error).name})`)
    }
    if (!this.started) return
    this.schedule(
      msUntilNextClose(new Date(), FUEL_MONTHS_MINUTES_AFTER_MIDNIGHT),
    )
  }
}
