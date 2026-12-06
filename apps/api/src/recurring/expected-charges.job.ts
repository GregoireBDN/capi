import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common'
import { asc, eq } from 'drizzle-orm'
import { msUntilNextClose } from '#/crypto/daily-close/daily-values'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import { usersTable } from '#/database/schema'
import { RecurringService } from './recurring.service'
import { parisToday } from '#/common/calendar'

/** The run starts this many minutes after midnight, Europe/Paris. */
export const EXPECTED_CHARGES_MINUTES_AFTER_MIDNIGHT = 10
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
export class ExpectedChargesJob implements OnModuleDestroy {
  private readonly logger = new Logger(ExpectedChargesJob.name)
  private timer: NodeJS.Timeout | null = null
  private started = false

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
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

  /** One run over every owner; returns how many charges were created. */
  run(now: Date = new Date()): Promise<number> {
    return outsideOwnerScope(async () => {
      const today = parisToday(now)
      const owners = await this.database.db
        .select({ id: usersTable.id })
        .from(usersTable)
        // The admin account holds no data (#704).
        .where(eq(usersTable.role, 'user'))
        .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
      let created = 0
      for (const { id } of owners) {
        try {
          created += await this.database.asOwner(id, () =>
            this.recurring.createExpectedCharges(today),
          )
        } catch (error) {
          // One owner's failure never stops the others'.
          this.logger.warn(
            `Expected charges failed for an owner (${(error as Error).name})`,
          )
        }
      }
      return created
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
      this.logger.warn(`Expected charges run failed (${(error as Error).name})`)
    }
    if (!this.started) return
    this.schedule(
      msUntilNextClose(new Date(), EXPECTED_CHARGES_MINUTES_AFTER_MIDNIGHT),
    )
  }
}
