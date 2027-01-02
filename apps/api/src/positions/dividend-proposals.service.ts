import { moduleOfAccountType } from '@capi/shared/modules'
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { and, eq, gt, inArray, isNull, lte } from 'drizzle-orm'
import { AccountsService } from '#/accounts'
import { oneYearBefore, parisToday } from '#/common/calendar'
import { normalizeDecimal } from '#/common/decimal'
import { DatabaseService } from '#/database/database.service'
import { ownModuleStates } from '#/database/request-scope/module-switches'
import {
  accountsTable,
  announcedDividendsTable,
  dividendRefusalsTable,
  dividendsTable,
} from '#/database/schema'
import { POSITION_ACCOUNT_TYPES } from '#/database/schema/domain-enums'
import { type Announced, proposalsOf } from './dividend-proposals'
import type { DividendProposalDto } from './dto/dividend-proposals.dto'
import { DIVIDENDS_ONLY_MESSAGE } from './dividends.service'
import { loadSecurities, loadStatements } from './positions.repository'
import { takesPositions } from './positions.service'

/**
 * The dividends Capi found and asks about in « À faire » (#1658): computed on
 * read from what the prices' source announced and what was held, never
 * written alone. Until the owner confirms one (a dividend that names it,
 * `DividendsService`), it counts in no total, no value and no statistic.
 * A kind of account switched off is not asked about (ADR 0013 § 5): an edge,
 * which computes no figure of the app.
 */
@Injectable()
export class DividendProposalsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
  ) {}

  private get db() {
    return this.database.db
  }

  /** Newest first. */
  async list(now: Date = new Date()): Promise<DividendProposalDto[]> {
    const today = parisToday(now)
    const since = oneYearBefore(today)
    const announced = await this.announced(since, today)
    if (announced.length === 0) return []
    const modules = await ownModuleStates(this.db)
    const types = POSITION_ACCOUNT_TYPES.filter(
      (type) => modules[moduleOfAccountType(type)!],
    )
    const accounts = await this.db
      .select({ id: accountsTable.id, name: accountsTable.name })
      .from(accountsTable)
      .where(
        and(
          inArray(accountsTable.type, types),
          isNull(accountsTable.archivedAt),
        ),
      )
    const statements = await loadStatements(
      this.db,
      accounts.map(({ id }) => id),
    )
    const received = await this.db.select().from(dividendsTable)
    const refusals = await this.db.select().from(dividendRefusalsTable)
    const securities = await loadSecurities(this.db, [
      ...new Set(announced.map(({ securityId }) => securityId)),
    ])
    return accounts
      .flatMap(({ id: accountId, name: accountName }) =>
        proposalsOf({
          announced,
          statements: statements.get(accountId) ?? [],
          received: received.filter((row) => row.accountId === accountId),
          refused: new Set(
            refusals
              .filter((row) => row.accountId === accountId)
              .map((row) => row.announcedId),
          ),
          since,
          today,
        }).map(({ id, securityId, ...proposal }) => {
          const { isin, name } = securities.get(securityId)!
          return {
            ...proposal,
            announcedId: id,
            accountId,
            accountName,
            isin,
            securityName: name,
          }
        }),
      )
      .sort((a, b) => b.paidOn.localeCompare(a.paidOn))
  }

  /** « Pas reçu »: never proposed again on this account. */
  async refuse(accountId: string, announcedId: string): Promise<void> {
    await this.check(accountId, announcedId)
    await this.db
      .insert(dividendRefusalsTable)
      .values({ accountId, announcedId })
      .onConflictDoNothing()
  }

  /** « Annuler » after « Pas reçu ». */
  async takeBack(accountId: string, announcedId: string): Promise<void> {
    await this.check(accountId, announcedId)
    const r = dividendRefusalsTable
    await this.db
      .delete(r)
      .where(and(eq(r.accountId, accountId), eq(r.announcedId, announcedId)))
  }

  private async check(accountId: string, announcedId: string) {
    const account = await this.accounts.findOne(accountId, this.db)
    if (!takesPositions(account)) {
      throw new BadRequestException(DIVIDENDS_ONLY_MESSAGE)
    }
    if (account.archivedAt) {
      throw new BadRequestException('Cannot change an archived account')
    }
    const [known] = await this.db
      .select({ id: announcedDividendsTable.id })
      .from(announcedDividendsTable)
      .where(eq(announcedDividendsTable.id, announcedId))
    if (!known) throw new NotFoundException('Announced dividend not found')
  }

  private async announced(since: string, today: string): Promise<Announced[]> {
    const a = announcedDividendsTable
    const rows = await this.db
      .select()
      .from(a)
      .where(and(gt(a.paidOn, since), lte(a.paidOn, today)))
    return rows.map(
      ({ id, securityId, exDay, paidOn, amountPerShare, currency }) => ({
        id,
        securityId,
        exDay,
        paidOn,
        amountPerShare: normalizeDecimal(amountPerShare),
        currency,
      }),
    )
  }
}
