import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { and, eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import { AccountsService } from '#/accounts/accounts.service'
import { normalizeDecimal } from '#/common/decimal'
import { DatabaseService } from '#/database/database.service'
import * as schema from '#/database/schema'
import {
  balanceSnapshotsTable,
  POSITION_ACCOUNT_TYPES,
  positionLinesTable,
  positionStatementsTable,
  securitiesTable,
} from '#/database/schema'
import type {
  AccountType,
  PositionStatementSource,
} from '#/database/schema/domain-enums'
import type {
  PositionsDto,
  PutStatementDto,
  SecurityDto,
  SetCashDto,
  TradeDto,
  UpsertLineDto,
} from './dto/positions.dto'
import type {
  PreviewLineDto,
  StatementPreviewDto,
} from './dto/statement-preview.dto'
import {
  type Executor,
  loadPrices,
  loadSecurities,
  loadStatements,
  namedSecurities,
  revalue,
  securityIdsOf,
} from './positions.repository'
import { priceOn, statementOn } from './valuation'
import { parisToday } from '#/common/calendar'
import {
  afterStatement,
  decimalOrNull,
  pricesUnchanged,
  pricesWithStatement,
  removedLines,
  valueAfterCents,
} from './statement-preview'
import { afterTrade, type Held } from './trades'
import { toPositionsDto } from './positions-dto'
import {
  assertNoDuplicate,
  assertNotFuture,
  priceByHand,
  resolveLines,
  type ResolvedLine,
  securitiesByIsin,
  writeStatementPrices,
} from './statement-writes'

type Db = PostgresJsDatabase<typeof schema>

const POSITIONS_ONLY_MESSAGE =
  'Only a PEA or a compte-titres holds security positions'

/** Whether an account of this type holds positions (ADR 0006). */
export function takesPositions(account: { type: AccountType }): boolean {
  return (POSITION_ACCOUNT_TYPES as readonly AccountType[]).includes(
    account.type,
  )
}

/**
 * A PEA's lines (ADR 0006): dated statements of what it holds, the
 * securities' prices, and the account's value computed from them into
 * `balance_snapshots` in the same transaction as every write. Logs carry
 * counts only, never a quantity, a price, a value or a cost.
 */
@Injectable()
export class PositionsService {
  private readonly logger = new Logger(PositionsService.name)

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  private get db(): Db {
    return this.database.db
  }

  /** The lines as of today, their prices, values and results. */
  async get(accountId: string, now: Date = new Date()): Promise<PositionsDto> {
    const account = await this.accounts.findOne(accountId, this.db)
    if (!takesPositions(account)) {
      throw new BadRequestException(POSITIONS_ONLY_MESSAGE)
    }
    return this.read(this.db, accountId, parisToday(now))
  }

  /**
   * The securities the user has named (on a line or a dividend), by their
   * name (names fill the line editor). Never another user's (#822): row-level
   * security keeps the labels to the user's.
   */
  async securities(): Promise<SecurityDto[]> {
    return namedSecurities(this.db)
  }

  /** What writing this statement would change. Saves nothing. */
  async preview(
    accountId: string,
    asOf: string,
    dto: PutStatementDto,
    now: Date = new Date(),
  ): Promise<StatementPreviewDto> {
    const today = parisToday(now)
    assertNotFuture(asOf, today)
    assertNoDuplicate(dto.lines)
    const account = await this.accounts.findOne(accountId, this.db)
    assertPositionAccount(account)

    const statements =
      (await loadStatements(this.db, [accountId])).get(accountId) ?? []
    const before = statementOn(statements, asOf)
    const isins = dto.lines.map((line) => line.isin)
    const known = await securitiesByIsin(this.db, isins)
    const beforeIds = before ? securityIdsOf([before]) : []
    const securities = await loadSecurities(this.db, [
      ...beforeIds,
      ...[...known.values()].map((security) => security.id),
    ])
    const prices = await loadPrices(this.db, [...securities.keys()])

    const preview = { asOf, lines: dto.lines, known }
    const after = afterStatement(preview, dto.cashCents)
    const { pricesAfter, kept } = pricesWithStatement(preview, prices)

    const lines: PreviewLineDto[] = []
    const beforeLines = new Map(
      (before?.lines ?? []).map((line) => [line.securityId, line]),
    )
    for (const input of dto.lines) {
      const security = known.get(input.isin)
      const old = security ? beforeLines.get(security.id) : undefined
      const quantity = normalizeDecimal(input.quantity)
      const unitCost = decimalOrNull(input.unitCostEur)
      const price = security
        ? priceOn(pricesAfter, security.id, asOf)
        : decimalOrNull(input.priceEur) && {
            priceEur: decimalOrNull(input.priceEur)!,
          }
      lines.push({
        isin: input.isin,
        name: input.name ?? security?.name ?? null,
        status: !old
          ? 'new'
          : old.quantity === quantity && old.unitCostEur === unitCost
            ? 'unchanged'
            : 'changed',
        quantityBefore: old?.quantity ?? null,
        quantityAfter: quantity,
        unitCostBefore: old?.unitCostEur ?? null,
        unitCostAfter: unitCost,
        priceEur: price ? price.priceEur : null,
        priceKept: kept.has(input.isin),
      })
    }
    lines.push(...removedLines(preview, before, securities))
    const unknown = dto.lines.filter((line) => !known.has(line.isin))

    const [stored] = await this.db
      .select({
        valueCents: balanceSnapshotsTable.valueCents,
        source: balanceSnapshotsTable.source,
      })
      .from(balanceSnapshotsTable)
      .where(
        and(
          eq(balanceSnapshotsTable.accountId, accountId),
          eq(balanceSnapshotsTable.date, asOf),
        ),
      )
    const sameDay = before?.asOf === asOf
    return {
      asOf,
      comparedWith: before?.asOf ?? null,
      lines,
      cashBeforeCents: before?.cashCents ?? null,
      cashAfterCents: dto.cashCents,
      valueBeforeCents: stored?.valueCents ?? null,
      valueAfterCents: valueAfterCents(preview, after, pricesAfter),
      typedValueCents: stored?.source === 'typed' ? stored.valueCents : null,
      unknownWithoutName: unknown
        .filter((line) => line.name === undefined)
        .map((line) => line.isin),
      unchanged:
        sameDay &&
        before.cashCents === dto.cashCents &&
        lines.every((line) => line.status === 'unchanged') &&
        pricesUnchanged(preview, prices, kept),
    }
  }

  /**
   * Writes a whole statement of `asOf` (the MCP's statement read by Claude,
   * or a statement typed in the app): its lines replace that day's, its
   * prices become that day's `statement` prices (never over a manual one),
   * and the account's values are computed again from that day.
   */
  async putStatement(
    accountId: string,
    asOf: string,
    dto: PutStatementDto,
    source: PositionStatementSource,
    now: Date = new Date(),
  ): Promise<PositionsDto> {
    const today = parisToday(now)
    assertNotFuture(asOf, today)
    assertNoDuplicate(dto.lines)
    return this.db.transaction(async (tx) => {
      await this.writableAccount(tx, accountId)
      const resolved = await resolveLines(tx, dto.lines)
      await this.writeStatement(
        tx,
        accountId,
        asOf,
        dto.cashCents,
        resolved,
        source,
      )
      await writeStatementPrices(tx, asOf, resolved)
      const written = await revalue(tx, accountId, asOf, today)
      this.logger.log(
        `Statement written: ${resolved.length} lines, ${written} values`,
      )
      return this.read(tx, accountId, today)
    })
  }

  /**
   * Adds or changes one line as of today (a copy of the latest statement).
   * A price sent is the user's own of the day, for every account of theirs
   * that holds the security.
   */
  async upsertLine(
    accountId: string,
    isin: string,
    dto: UpsertLineDto,
    now: Date = new Date(),
  ): Promise<PositionsDto> {
    const today = parisToday(now)
    return this.editToday(
      accountId,
      today,
      async (tx, { lines, cashCents }) => {
        const [resolved] = await resolveLines(tx, [
          {
            isin,
            name: dto.name,
            quantity: dto.quantity,
            unitCostEur: dto.unitCostEur,
          },
        ])
        const others = lines.filter(
          (line) => line.securityId !== resolved.securityId,
        )
        const old = lines.find(
          (line) => line.securityId === resolved.securityId,
        )
        const { securityId } = resolved
        const { priceEur } = dto
        if (priceEur)
          await priceByHand(tx, { securityId, day: today, priceEur }, today)
        const line = {
          ...resolved,
          // An omitted PRU keeps the one known.
          unitCostEur:
            dto.unitCostEur === undefined
              ? (old?.unitCostEur ?? null)
              : resolved.unitCostEur,
        }
        return { lines: [...others, line], cashCents }
      },
    )
  }

  /**
   * Buys more of a title held, or sells some, as of today (#1956): how many
   * are left, what one costs on average and the money not invested follow.
   * The price paid is the day's one only while the title has none.
   */
  async trade(
    { accountId, isin }: { accountId: string; isin: string },
    dto: TradeDto,
    now: Date = new Date(),
  ): Promise<PositionsDto> {
    const today = parisToday(now)
    return this.editToday(accountId, today, async (tx, held) => {
      const security = (await securitiesByIsin(tx, [isin])).get(isin)
      const after = afterTrade(held, security?.id, dto)
      const securityId = security!.id
      const prices = await loadPrices(tx, [securityId])
      if (!priceOn(prices, securityId, today)) {
        const priceEur = dto.unitPriceEur
        await priceByHand(tx, { securityId, day: today, priceEur }, today)
      }
      return after
    })
  }

  /** Removes one line as of today: it was never there, or is no longer. */
  async removeLine(
    accountId: string,
    isin: string,
    now: Date = new Date(),
  ): Promise<PositionsDto> {
    const today = parisToday(now)
    return this.editToday(
      accountId,
      today,
      async (tx, { lines, cashCents }) => {
        const security = (await securitiesByIsin(tx, [isin])).get(isin)
        const left = lines.filter((line) => line.securityId !== security?.id)
        if (left.length === lines.length) {
          throw new NotFoundException('No such line')
        }
        return { lines: left, cashCents }
      },
    )
  }

  /** Sets the cash as of today. */
  async setCash(
    accountId: string,
    { cashCents }: SetCashDto,
    now: Date = new Date(),
  ): Promise<PositionsDto> {
    return this.editToday(accountId, parisToday(now), async (_tx, held) => ({
      ...held,
      cashCents,
    }))
  }

  /** Deletes the statement of a day; values are computed again from it. */
  async removeStatement(
    accountId: string,
    asOf: string,
    now: Date = new Date(),
  ): Promise<PositionsDto> {
    const today = parisToday(now)
    return this.db.transaction(async (tx) => {
      await this.writableAccount(tx, accountId)
      const deleted = await tx
        .delete(positionStatementsTable)
        .where(
          and(
            eq(positionStatementsTable.accountId, accountId),
            eq(positionStatementsTable.asOf, asOf),
          ),
        )
        .returning({ id: positionStatementsTable.id })
      if (deleted.length === 0)
        throw new NotFoundException('No statement that day')
      await revalue(tx, accountId, asOf, today)
      return this.read(tx, accountId, today)
    })
  }

  /**
   * A manual price of a day for a known security, the user's own (#821):
   * every account of theirs holding it gets its values computed again from
   * that day; nobody else's figures change.
   */
  async setPrice(
    isin: string,
    day: string,
    priceEur: string,
    now: Date = new Date(),
  ): Promise<void> {
    const today = parisToday(now)
    assertNotFuture(day, today)
    await this.db.transaction(async (tx) => {
      const [security] = await tx
        .select({ id: securitiesTable.id })
        .from(securitiesTable)
        .where(eq(securitiesTable.isin, isin))
      if (!security) throw new NotFoundException('Unknown security')
      await priceByHand(tx, { securityId: security.id, day, priceEur }, today)
    })
  }

  /* ------------------------------------------------------------------ */

  /**
   * Runs a hand edit on the lines as of today: today's statement if there is
   * one, else a copy of the latest one dated today (the past is never
   * rewritten by an edit).
   */
  private editToday(
    accountId: string,
    today: string,
    edit: (tx: Executor, held: Held) => Promise<Held>,
  ): Promise<PositionsDto> {
    return this.db.transaction(async (tx) => {
      await this.writableAccount(tx, accountId)
      const statements =
        (await loadStatements(tx, [accountId])).get(accountId) ?? []
      const latest = statementOn(statements, today)
      const { lines, cashCents } = await edit(tx, {
        lines: (latest?.lines ?? []).map((line) => ({
          ...line,
          priceEur: null,
        })),
        cashCents: latest?.cashCents ?? 0,
      })
      const source = latest?.asOf === today ? latest.source : 'typed'
      await this.writeStatement(tx, accountId, today, cashCents, lines, source)
      await revalue(tx, accountId, today, today)
      return this.read(tx, accountId, today)
    })
  }

  private async writableAccount(tx: Executor, accountId: string) {
    const account = await this.accounts.findOne(accountId, tx)
    if (account.archivedAt) {
      throw new BadRequestException('Cannot change an archived account')
    }
    assertPositionAccount(account)
    return account
  }

  private async writeStatement(
    tx: Executor,
    accountId: string,
    asOf: string,
    cashCents: number,
    lines: readonly ResolvedLine[],
    source: PositionStatementSource,
  ) {
    const [statement] = await tx
      .insert(positionStatementsTable)
      .values({ accountId, asOf, cashCents, source })
      .onConflictDoUpdate({
        target: [
          positionStatementsTable.accountId,
          positionStatementsTable.asOf,
        ],
        set: { cashCents, source },
      })
      .returning({ id: positionStatementsTable.id })
    await tx
      .delete(positionLinesTable)
      .where(eq(positionLinesTable.statementId, statement.id))
    if (lines.length > 0) {
      await tx.insert(positionLinesTable).values(
        lines.map((line) => ({
          statementId: statement.id,
          securityId: line.securityId,
          quantity: line.quantity,
          unitCostEur: line.unitCostEur,
        })),
      )
    }
  }

  /** The positions DTO of the statement in force on `today`. */
  private async read(
    executor: Executor,
    accountId: string,
    today: string,
  ): Promise<PositionsDto> {
    const statements =
      (await loadStatements(executor, [accountId])).get(accountId) ?? []
    const current = statementOn(statements, today)
    const ids = current ? securityIdsOf([current]) : []
    const [securities, prices] = await Promise.all([
      loadSecurities(executor, ids),
      loadPrices(executor, ids),
    ])
    return toPositionsDto(accountId, today, {
      statements,
      current,
      securities,
      prices,
    })
  }
}

function assertPositionAccount(account: { type: AccountType }) {
  if (!takesPositions(account)) {
    throw new BadRequestException(POSITIONS_ONLY_MESSAGE)
  }
}
