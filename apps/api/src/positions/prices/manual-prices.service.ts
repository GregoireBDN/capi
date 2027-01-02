import { Inject, Injectable, NotFoundException } from '@nestjs/common'
import { AccountsService } from '#/accounts'
import { parisToday } from '#/common/calendar'
import { DatabaseService } from '#/database/database.service'
import type { SetPricesDto } from '../dto/positions.dto'
import { writablePositionAccount } from '../position-account'
import { loadStatements } from '../positions.repository'
import {
  assertNoDuplicate,
  assertNotFuture,
  pricesByHand,
  securitiesByIsin,
} from '../statement-writes'
import { statementOn } from '../valuation'

/**
 * The prices a user types (#821), their own: every account of theirs holding
 * one of the securities gets its values computed again from that day; nobody
 * else's figures change. Nothing is logged.
 */
@Injectable()
export class ManualPricesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  /** The price of a known security on a day. */
  async setPrice(
    { isin, day, priceEur }: { isin: string; day: string; priceEur: string },
    now: Date = new Date(),
  ): Promise<void> {
    const today = parisToday(now)
    assertNotFuture(day, today)
    await this.database.db.transaction(async (tx) => {
      const security = (await securitiesByIsin(tx, [isin])).get(isin)
      if (!security) throw new NotFoundException('Unknown security')
      const price = { securityId: security.id, priceEur }
      await pricesByHand(tx, [price], { day, today })
    })
  }

  /** Today's prices of several titles an account holds, all or none (#1990). */
  async setPrices(
    accountId: string,
    { prices }: SetPricesDto,
    now: Date = new Date(),
  ): Promise<void> {
    const today = parisToday(now)
    assertNoDuplicate(prices)
    await this.database.db.transaction(async (tx) => {
      await writablePositionAccount(this.accounts, tx, accountId)
      const statements = await loadStatements(tx, [accountId])
      const held = statementOn(statements.get(accountId) ?? [], today)?.lines
      const known = await securitiesByIsin(
        tx,
        prices.map(({ isin }) => isin),
      )
      const typed = prices.map(({ isin, priceEur }) => {
        const line = held?.find((l) => l.securityId === known.get(isin)?.id)
        if (!line) throw new NotFoundException('No such line')
        return { securityId: line.securityId, priceEur }
      })
      await pricesByHand(tx, typed, { day: today, today })
    })
  }
}
