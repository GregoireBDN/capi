import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { parisToday } from '#/common/calendar'
import { msUntilNextClose } from '#/common/paris-time'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { refreshEstimates } from './estimates'

/** The run starts this many minutes after midnight, Europe/Paris. */
export const ESTIMATES_MINUTES_AFTER_MIDNIGHT = 25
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
export class InvestmentEstimatesJob implements OnModuleDestroy {
  private readonly logger = new Logger(InvestmentEstimatesJob.name)
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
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

  /** One run over every owner; returns how many estimates were written. */
  run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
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
            refreshEstimates(this.database.db, today),
          )
        } catch (error) {
          // One owner's failure never stops the others'.
          this.logger.warn(
            `Estimated values failed for an owner (${(error as Error).name})`,
          )
        }
      }
      if (written > 0) this.logger.log(`Estimated values: ${written} written`)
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
      this.logger.warn(`Estimated values run failed (${(error as Error).name})`)
    }
    if (!this.started) return
    this.schedule(
      msUntilNextClose(new Date(), ESTIMATES_MINUTES_AFTER_MIDNIGHT),
    )
  }
}
