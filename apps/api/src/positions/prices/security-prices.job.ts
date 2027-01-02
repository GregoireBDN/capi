import { Inject, Injectable, Logger } from '@nestjs/common'
import { and, eq, inArray, max, sql } from 'drizzle-orm'
import { addDays, oneYearBefore, parisToday } from '#/common/calendar'
import { HOUR_MS, MINUTE_MS } from '#/common/durations'
import { TimerJob } from '#/common/jobs/timer-job'
import { fitsNumeric } from '#/common/decimal'
import { DatabaseService, outsideOwnerScope } from '#/database/database.service'
import {
  accountsTable,
  securitiesTable,
  securityPricesTable,
  usersTable,
} from '#/database/schema'
import {
  accountsHolding,
  loadStatements,
  revalue,
  securityIdsOf,
} from '../positions.repository'
import { statementOn } from '../valuation'
import { heldSince, saveAnnounced } from './announced-dividends'
import {
  type ClosingPrice,
  SECURITY_PRICE_SOURCE,
  SecurityPriceError,
  type SecurityPriceSource,
} from './security-price-provider'

/** The first run starts this long after the server. */
const BOOT_DELAY_MS = MINUTE_MS
/** No call before this hour in Paris: the evening's closes are in by then. */
const FIRST_HOUR = 6
/** `security_prices.price_eur` is `numeric(38, 12)`. */
const PRICE_INTEGER_DIGITS = 26
const PRICE_SCALE = 12

/** A security's dividends are read again after this many days. */
const DIVIDENDS_EVERY_DAYS = 7
/** Calls a day the prices leave to the dividends while some are due. */
const DIVIDEND_CALLS = 4

interface HeldSecurity {
  id: string
  isin: string
  /** Day of its latest price, whatever its source. */
  pricedOn: string | null
}

/**
 * Securities' closing prices (ADR 0016, #1656), for the one account the
 * source serves. Every hour from 6:00 in Paris, each security held today
 * whose price is older than the last weekday is asked for, the oldest price
 * first, once a day at most and within the source's daily calls: a security
 * just added gets its price within the hour. A failure stops the run and
 * keeps the last prices. Then, with the calls left (`DIVIDEND_CALLS` kept for
 * them), what each security held in the past year paid (#1658), once a week.
 * Only an ISIN or its ticker is sent; logs carry counts only.
 */
@Injectable()
export class SecurityPricesJob extends TimerJob {
  protected readonly logger = new Logger(SecurityPricesJob.name)
  protected readonly runName = 'Security prices'
  /** Securities already asked for on `askedOn` (Paris). */
  private readonly asked = new Set<string>()
  private askedOn = ''
  /** Calls made on `callsOn` (UTC, when the source starts a new day). */
  private calls = 0
  private callsOn = ''
  /** The day each security's dividends were last asked for (Paris). */
  private readonly dividendsOn = new Map<string, string>()

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SECURITY_PRICE_SOURCE)
    private readonly source: SecurityPriceSource | null,
  ) {
    super()
  }

  /** One run; returns how many prices were written. */
  async run(now: Date = new Date()): Promise<number> {
    const source = this.source
    if (!source || parisHour(now) < FIRST_HOUR) return 0
    return outsideOwnerScope(async () => {
      const userId = await this.servedUser(source.onlyFor)
      if (!userId) return 0
      const today = parisToday(now)
      this.startDay(today, now)
      const held = await this.database.asOwner(userId, () => this.held(today))
      const due = held
        .filter((s) => (s.pricedOn ?? '') < lastWeekday(today))
        .filter((s) => !this.asked.has(s.id))
        .sort((a, b) => ((a.pricedOn ?? '') < (b.pricedOn ?? '') ? -1 : 1))
      const paying = await this.dividendsDue(userId, today)
      const kept = Math.min(
        DIVIDEND_CALLS,
        paying.reduce((n, s) => n + source.provider.dividendCalls(s.isin), 0),
      )
      const { written, stopped } = await this.priceAll(source, due, {
        userId,
        today,
        maxCalls: source.provider.dailyCalls - kept,
      })
      if (written > 0) this.logger.log(`Security prices: ${written} written`)
      if (!stopped) await this.readDividends(source, paying, { userId, today })
      return written
    })
  }

  protected firstDelayMs(): number {
    return BOOT_DELAY_MS
  }

  protected nextDelayMs(): number {
    return HOUR_MS
  }

  private startDay(today: string, now: Date) {
    if (this.askedOn !== today) this.asked.clear()
    this.askedOn = today
    const utcDay = now.toISOString().slice(0, 10)
    if (this.callsOn !== utcDay) this.calls = 0
    this.callsOn = utcDay
  }

  private async servedUser(email: string): Promise<string | null> {
    const [user] = await this.database.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(
          eq(sql`lower(${usersTable.email})`, email.toLowerCase()),
          eq(usersTable.role, 'user'),
        ),
      )
    return user?.id ?? null
  }

  /** What the user's accounts hold today, one row per security. */
  private async held(today: string): Promise<HeldSecurity[]> {
    const db = this.database.db
    const accounts = await db
      .select({ id: accountsTable.id })
      .from(accountsTable)
    const statements = await loadStatements(
      db,
      accounts.map((account) => account.id),
    )
    const current = [...statements.values()].flatMap(
      (list) => statementOn(list, today) ?? [],
    )
    const ids = securityIdsOf(current)
    if (ids.length === 0) return []
    return db
      .select({
        id: securitiesTable.id,
        isin: securitiesTable.isin,
        pricedOn: max(securityPricesTable.day),
      })
      .from(securitiesTable)
      .leftJoin(
        securityPricesTable,
        eq(securityPricesTable.securityId, securitiesTable.id),
      )
      .where(inArray(securitiesTable.id, ids))
      .groupBy(securitiesTable.id, securitiesTable.isin)
  }

  private async priceAll(
    { provider }: SecurityPriceSource,
    due: readonly HeldSecurity[],
    {
      userId,
      today,
      maxCalls,
    }: { userId: string; today: string; maxCalls: number },
  ): Promise<{ written: number; stopped: boolean }> {
    let written = 0
    for (const security of due) {
      if (this.calls >= maxCalls) break
      this.calls++
      this.asked.add(security.id)
      try {
        const close = await provider.latestClose(security.isin)
        if (!close || !writable(close, today)) continue
        const isNew = await this.database.asOwner(userId, () =>
          this.write(security.id, close, today),
        )
        if (isNew) written++
      } catch (error) {
        if (!(error instanceof SecurityPriceError)) throw error
        // Out of reach for now: asked again at the next run.
        if (isPassing(error)) this.asked.delete(security.id)
        this.logger.warn(
          `Security prices stopped (${error.reason}); keeping the last known prices`,
        )
        return { written, stopped: true }
      }
    }
    return { written, stopped: false }
  }

  /** Whose dividends were not read this week, the longest ago first. */
  private async dividendsDue(userId: string, today: string) {
    const held = await this.database.asOwner(userId, () =>
      heldSince(this.database.db, oneYearBefore(today)),
    )
    const before = addDays(today, 1 - DIVIDENDS_EVERY_DAYS)
    const readOn = (id: string) => this.dividendsOn.get(id) ?? ''
    return held
      .filter(({ id }) => readOn(id) < before)
      .sort((a, b) => readOn(a.id).localeCompare(readOn(b.id)))
  }

  private async readDividends(
    { provider }: SecurityPriceSource,
    due: readonly { id: string; isin: string }[],
    { userId, today }: { userId: string; today: string },
  ): Promise<void> {
    let written = 0
    for (const { id, isin } of due) {
      const calls = provider.dividendCalls(isin)
      if (this.calls + calls > provider.dailyCalls) break
      this.calls += calls
      try {
        const paid = await provider.dividends(isin, oneYearBefore(today))
        this.dividendsOn.set(id, today)
        written += await this.database.asOwner(userId, () =>
          saveAnnounced(this.database.db, {
            securityId: id,
            announced: paid,
            today,
          }),
        )
      } catch (error) {
        if (!(error instanceof SecurityPriceError)) throw error
        // One that answers badly does not hold the others back every hour;
        // a refusal of the source ends the day.
        if (error.reason === 'http' || error.reason === 'malformed')
          this.dividendsOn.set(id, today)
        else if (!isPassing(error)) this.calls = provider.dailyCalls
        this.logger.warn(`Announced dividends stopped (${error.reason})`)
        break
      }
    }
    if (written > 0) this.logger.log(`Announced dividends: ${written} written`)
  }

  /** Writes a close, never over another price of its day (ADR 0006 § 1). */
  private write(
    securityId: string,
    close: ClosingPrice,
    today: string,
  ): Promise<boolean> {
    const p = securityPricesTable
    return this.database.db.transaction(async (tx) => {
      const rows = await tx
        .insert(p)
        .values({ securityId, ...close, source: 'provider' })
        .onConflictDoNothing({ target: [p.userId, p.securityId, p.day] })
        .returning({ id: p.id })
      if (rows.length === 0) return false
      for (const accountId of await accountsHolding(tx, [securityId])) {
        await revalue(tx, accountId, close.day, today)
      }
      return true
    })
  }
}

/** Out of reach for a moment, not refused. */
const isPassing = ({ reason }: SecurityPriceError) =>
  reason === 'timeout' || reason === 'network'

function writable({ day, priceEur }: ClosingPrice, today: string): boolean {
  return (
    day <= today && fitsNumeric(priceEur, PRICE_INTEGER_DIGITS, PRICE_SCALE)
  )
}

function parisHour(now: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  )
}

/** The last weekday before `today`: the latest day with a close. */
function lastWeekday(today: string): string {
  let day = addDays(today, -1)
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) {
    day = addDays(day, -1)
  }
  return day
}
