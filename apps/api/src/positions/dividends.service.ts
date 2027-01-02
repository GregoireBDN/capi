import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, desc, eq, sql } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { AccountsService } from '#/accounts'
import { DatabaseService } from '#/database/database.service'
import type * as schema from '#/database/schema'
import {
  announcedDividendsTable,
  dividendsTable,
  securitiesTable,
  securityLabelsTable,
} from '#/database/schema'
import { nameSecurity } from './positions.repository'
import { takesPositions } from './positions.service'
import type {
  DividendDto,
  DividendsDto,
  SaveDividendDto,
} from './dto/dividends.dto'
import { oneYearBefore, parisToday } from '#/common/calendar'

type Db = PostgresJsDatabase<typeof schema>
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0]
type Executor = Db | Tx

export const DIVIDENDS_ONLY_MESSAGE =
  'Only a PEA or a compte-titres records dividends'

/**
 * The dividends of a compte-titres (#414) or a PEA (#1658): typed by the
 * owner, or proposed by Capi and confirmed by them, shown on the account's
 * page as information. They change neither its value (the cash they brought is in
 * its statements) nor what was invested, and no tax is computed. Never
 * logged: they are amounts.
 */
@Injectable()
export class DividendsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  async list(accountId: string, now: Date = new Date()): Promise<DividendsDto> {
    const account = await this.accounts.findOne(accountId, this.db)
    if (!takesPositions(account)) {
      throw new BadRequestException(DIVIDENDS_ONLY_MESSAGE)
    }
    return this.read(this.db, accountId, parisToday(now))
  }

  create(
    accountId: string,
    dto: SaveDividendDto,
    now: Date = new Date(),
  ): Promise<DividendsDto> {
    return this.db.transaction(async (tx) => {
      const today = await this.writable(tx, accountId, dto, now)
      const { announcedId } = dto
      const d = dividendsTable
      await tx
        .insert(d)
        .values({
          accountId,
          paidOn: dto.paidOn,
          amountCents: dto.amountCents,
          securityId: announcedId
            ? await announcedSecurityId(tx, announcedId)
            : await securityId(tx, dto.isin),
          announcedId,
        })
        // Confirmed twice (a lost answer sent again): written once.
        .onConflictDoNothing({
          target: [d.userId, d.accountId, d.announcedId],
        })
      return this.read(tx, accountId, today)
    })
  }

  update(
    accountId: string,
    dividendId: string,
    dto: SaveDividendDto,
    now: Date = new Date(),
  ): Promise<DividendsDto> {
    return this.db.transaction(async (tx) => {
      const today = await this.writable(tx, accountId, dto, now)
      const [updated] = await tx
        .update(dividendsTable)
        .set({
          paidOn: dto.paidOn,
          amountCents: dto.amountCents,
          securityId: await securityId(tx, dto.isin),
        })
        .where(
          and(
            eq(dividendsTable.id, dividendId),
            eq(dividendsTable.accountId, accountId),
          ),
        )
        .returning({ id: dividendsTable.id })
      if (!updated) throw new NotFoundException('Dividend not found')
      return this.read(tx, accountId, today)
    })
  }

  remove(
    accountId: string,
    dividendId: string,
    now: Date = new Date(),
  ): Promise<DividendsDto> {
    return this.db.transaction(async (tx) => {
      await this.writableAccount(tx, accountId)
      const [removed] = await tx
        .delete(dividendsTable)
        .where(
          and(
            eq(dividendsTable.id, dividendId),
            eq(dividendsTable.accountId, accountId),
          ),
        )
        .returning({ id: dividendsTable.id })
      if (!removed) throw new NotFoundException('Dividend not found')
      return this.read(tx, accountId, parisToday(now))
    })
  }

  /** Checks the account and the day; returns today in Paris. */
  private async writable(
    tx: Executor,
    accountId: string,
    dto: SaveDividendDto,
    now: Date,
  ): Promise<string> {
    await this.writableAccount(tx, accountId)
    const today = parisToday(now)
    if (dto.paidOn > today) {
      throw new BadRequestException(`Date ${dto.paidOn} is in the future`)
    }
    return today
  }

  private async writableAccount(tx: Executor, accountId: string) {
    const account = await this.accounts.findOne(accountId, tx)
    if (!takesPositions(account)) {
      throw new BadRequestException(DIVIDENDS_ONLY_MESSAGE)
    }
    if (account.archivedAt) {
      throw new BadRequestException('Cannot change an archived account')
    }
  }

  private async read(
    executor: Executor,
    accountId: string,
    today: string,
  ): Promise<DividendsDto> {
    const rows = await executor
      .select({
        id: dividendsTable.id,
        paidOn: dividendsTable.paidOn,
        amountCents: dividendsTable.amountCents,
        isin: securitiesTable.isin,
        // The user's own name for it (#821), else the shared one.
        securityName: sql<
          string | null
        >`coalesce(${securityLabelsTable.name}, ${securitiesTable.name})`,
      })
      .from(dividendsTable)
      .leftJoin(
        securitiesTable,
        eq(securitiesTable.id, dividendsTable.securityId),
      )
      .leftJoin(
        securityLabelsTable,
        eq(securityLabelsTable.securityId, dividendsTable.securityId),
      )
      .where(eq(dividendsTable.accountId, accountId))
      .orderBy(desc(dividendsTable.paidOn), desc(dividendsTable.createdAt))
    const dividends: DividendDto[] = rows
    const yearAgo = oneYearBefore(today)
    return {
      accountId,
      totalCents: sum(dividends),
      last12MonthsCents: sum(dividends.filter((d) => d.paidOn > yearAgo)),
      dividends,
    }
  }
}

function sum(dividends: readonly { amountCents: number }[]): number {
  return dividends.reduce((total, d) => total + d.amountCents, 0)
}

/** What paid a dividend Capi proposed (#1658): one of the user's own. */
async function announcedSecurityId(
  executor: Executor,
  announcedId: string,
): Promise<string> {
  const a = announcedDividendsTable
  const [announced] = await executor
    .select({ securityId: a.securityId })
    .from(a)
    .where(eq(a.id, announcedId))
  if (!announced) throw new NotFoundException('Announced dividend not found')
  return announced.securityId
}

/**
 * The security of an ISIN the app knows; null when none is said. It joins
 * the securities the user knows (#822), under the name they already gave.
 */
async function securityId(
  executor: Executor,
  isin: string | null | undefined,
): Promise<string | null> {
  if (isin === null || isin === undefined) return null
  const [security] = await executor
    .select({ id: securitiesTable.id, name: securitiesTable.name })
    .from(securitiesTable)
    .where(eq(securitiesTable.isin, isin))
    .limit(1)
  if (!security) throw new BadRequestException(`Unknown security ${isin}`)
  await nameSecurity(executor, security.id, security.name, false)
  return security.id
}
