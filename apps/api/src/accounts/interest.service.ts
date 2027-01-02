import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, asc, desc, eq, lte } from 'drizzle-orm'
import { isCalendarDate, parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  balanceSnapshotsTable,
  bankAmountCents,
  bankBookingDate,
  savingsRatesTable,
  transactionsTable,
} from '#/database/schema'
import { balanceHistory } from './balance-history'
import type { AccountInterestDto } from './dto/interest.dto'
import { rateOn, yearInterest } from './interest'

/**
 * The rate of a savings account and the interest it brings this year
 * (#2001). Information only: no balance, statistic, budget or forecast
 * reads it. The interest really paid is a transaction like any other.
 */
@Injectable()
export class InterestService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db
  }

  async interest(
    id: string,
    now: Date = new Date(),
  ): Promise<AccountInterestDto> {
    await this.savingsAccount(id)
    const today = parisToday(now)
    const year = Number(today.slice(0, 4))
    const paidOn = `${year}-12-31`
    const r = savingsRatesTable
    const [rates, points] = await Promise.all([
      this.db
        .select({ effectiveFrom: r.effectiveFrom, bps: r.bps })
        .from(r)
        .where(eq(r.accountId, id))
        .orderBy(desc(r.effectiveFrom)),
      this.balances(id, { from: `${year - 1}-12-31`, today, to: paidOn }),
    ])
    return {
      year,
      currentBps: rateOn(rates, today),
      rates,
      ...yearInterest(year, points, rates, today),
      paidOn,
    }
  }

  /** Sets the rate that applies from a day on, in place of the day's. */
  async setRate(
    id: string,
    effectiveFrom: string,
    bps: number,
  ): Promise<AccountInterestDto> {
    checkDay(effectiveFrom)
    await this.savingsAccount(id)
    const r = savingsRatesTable
    await this.db
      .insert(r)
      .values({ accountId: id, effectiveFrom, bps })
      .onConflictDoUpdate({
        target: [r.userId, r.accountId, r.effectiveFrom],
        set: { bps },
      })
    return this.interest(id)
  }

  /** Removes the rate of a day: the one before it applies again. */
  async removeRate(
    id: string,
    effectiveFrom: string,
  ): Promise<AccountInterestDto> {
    checkDay(effectiveFrom)
    await this.savingsAccount(id)
    const r = savingsRatesTable
    const removed = await this.db
      .delete(r)
      .where(and(eq(r.accountId, id), eq(r.effectiveFrom, effectiveFrom)))
      .returning({ id: r.id })
    if (removed.length === 0) throw new NotFoundException('Rate not found')
    return this.interest(id)
  }

  private async savingsAccount(id: string): Promise<void> {
    const [account] = await this.db
      .select({ type: accountsTable.type })
      .from(accountsTable)
      .where(eq(accountsTable.id, id))
      .limit(1)
    if (!account) throw new NotFoundException('Account not found')
    if (account.type !== 'savings') {
      throw new BadRequestException('Only a savings account has a rate')
    }
  }

  /**
   * End-of-day balances of the days asked, the same as the account page's
   * curve; the days after today carry today's balance.
   */
  private async balances(
    id: string,
    { from, today, to }: { from: string; today: string; to: string },
  ) {
    const t = transactionsTable
    const s = balanceSnapshotsTable
    const [rows, snapshots] = await Promise.all([
      this.db
        .select({
          date: bankBookingDate,
          amountCents: bankAmountCents,
          balanceAfterCents: t.balanceAfterCents,
        })
        .from(t)
        .where(and(eq(t.accountId, id), lte(bankBookingDate, today)))
        .orderBy(asc(bankBookingDate), asc(t.id)),
      this.db
        .select({ date: s.date, valueCents: s.valueCents })
        .from(s)
        .where(and(eq(s.accountId, id), lte(s.date, today)))
        .orderBy(asc(s.date)),
    ])
    return balanceHistory(rows, snapshots, from, to)
  }
}

function checkDay(day: string): void {
  if (!isCalendarDate(day)) throw new BadRequestException('Invalid date')
}
