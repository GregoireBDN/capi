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
import { closeExpiredGiftCards } from './gift-cards'

/** The run starts this many minutes after midnight, Europe/Paris. */
export const GIFT_CARDS_MINUTES_AFTER_MIDNIGHT = 5
/** The first run starts this long after the server. */
const BOOT_DELAY_MS = 30_000

/**
 * Expired gift cards (#941): shortly after midnight (Europe/Paris) and once
 * on boot, each owner's open cards past their last day are closed, what is
 * left written off (`closeExpiredGiftCards`), in a transaction of their own
 * (`asOwner`). Started by `main.ts` only. Logs carry counts only.
 */
@Injectable()
export class GiftCardsJob implements OnModuleDestroy {
  private readonly logger = new Logger(GiftCardsJob.name)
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

  /** One run over every owner; returns how many cards were closed. */
  run(now: Date = new Date()): Promise<number> {
    const today = parisToday(now)
    return outsideOwnerScope(async () => {
      const owners = await this.database.db
        .select({ id: usersTable.id })
        .from(usersTable)
        // The admin account holds no data (#704).
        .where(eq(usersTable.role, 'user'))
        .orderBy(asc(usersTable.createdAt), asc(usersTable.id))
      let closed = 0
      for (const { id } of owners) {
        try {
          closed += await this.database.asOwner(id, () =>
            closeExpiredGiftCards(this.database.db, today),
          )
        } catch (error) {
          // One owner's failure never stops the others'.
          this.logger.warn(
            `Expired gift cards failed for an owner (${(error as Error).name})`,
          )
        }
      }
      if (closed > 0) this.logger.log(`Expired gift cards: ${closed} closed`)
      return closed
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
      this.logger.warn(
        `Expired gift cards run failed (${(error as Error).name})`,
      )
    }
    if (!this.started) return
    this.schedule(
      msUntilNextClose(new Date(), GIFT_CARDS_MINUTES_AFTER_MIDNIGHT),
    )
  }
}
