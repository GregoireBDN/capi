import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { and, asc, eq, inArray, isNull } from 'drizzle-orm'
import {
  AccountsService,
  type AccountWithBalance,
} from '#/accounts/accounts.service'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  balanceSnapshotsTable,
  cryptoHoldingsTable,
  type SelectAccount,
} from '#/database/schema'
import { formatQuantity } from '#/crypto/imports/quantity'
import { CryptoCostBasisService, type Executor } from './cost-basis.service'
import { CryptoPricesService, type RefreshMode } from './crypto-prices.service'
import type {
  AccountHoldingsDto,
  CryptoPriceDto,
  CryptoSettingsDto,
  CryptoSummaryDto,
  HoldingDto,
  SaveHoldingDto,
} from './dto/crypto.dto'
import type { CryptoPortfolioDto } from './dto/crypto-portfolio.dto'
import { lastFed, portfolioDto, summaryTotals } from './crypto-portfolio'
import { WalletSyncService } from './wallet-sync/wallet-sync.service'
import {
  type CryptoAccount,
  type ValuationRead,
  valueAccount,
} from './account-valuation'
import { boughtAnswers, manualLines } from './manual-lines'
import { assertNotWallet, isUniqueViolation, toHoldingDto } from './crypto-dtos'

export { hasKnownCost, realisedGains } from './crypto-costs'
export { WALLET_HOLDINGS_MESSAGE } from './crypto-dtos'

const h = cryptoHoldingsTable
const s = balanceSnapshotsTable

/**
 * A live refresh (#381): `auto` does what is due (prices older than the TTL,
 * wallets not read within their interval), `force` everything (« Actualiser »).
 */
export type LiveRefreshMode = 'auto' | 'force'

/**
 * Crypto holdings (quantity of an asset per wallet or exchange inside a
 * crypto account) and their valuation at the last known EUR prices.
 *
 * Valuing an account gives today's live value (holdings × the last known
 * prices) and stores nothing (#366): its stored values are the `computed`
 * points of the daily close (`CryptoDailyCloseService`), one per day, which
 * balances, performance and the net worth read through the usual snapshot
 * path.
 *
 * Reads (`holdings`, `portfolio`, `summary`) answer from the database only
 * (#381): stored holdings, last known prices (flagged stale after the TTL),
 * last sync times, and `refreshDue` when a live refresh would do something.
 * The network (prices, wallet chains) is only asked by the refreshes, which
 * the pages fire after their first render (`auto`) or on « Actualiser »
 * (`force`).
 */
@Injectable()
export class CryptoService {
  private readonly costBasis: CryptoCostBasisService

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(CryptoPricesService) private readonly prices: CryptoPricesService,
    @Inject(WalletSyncService) private readonly walletSync: WalletSyncService,
    @Optional()
    @Inject(CryptoCostBasisService)
    costBasis?: CryptoCostBasisService,
  ) {
    this.costBasis = costBasis ?? new CryptoCostBasisService(database)
  }

  private get db() {
    return this.database.db
  }

  async holdings(
    accountId: string,
    now: Date = new Date(),
  ): Promise<AccountHoldingsDto> {
    const account = await this.cryptoAccount(accountId)
    const [result] = await this.valuate([account], 'none', now)
    return result
  }

  /**
   * Today's live valuation of the open crypto accounts among `ids` (#366)
   * at the stored prices, without refreshing them: its `snapshot` is the
   * last point of an account's « Évolution » (null while a holding has no
   * price, or while it holds nothing worth anything and was never valued),
   * its totals the invested amount and gain of the replay (#373).
   */
  async live(
    ids: readonly string[],
    now: Date = new Date(),
  ): Promise<Map<string, AccountHoldingsDto>> {
    if (ids.length === 0) return new Map()
    const accounts = await this.db
      .select()
      .from(accountsTable)
      .where(
        and(
          inArray(accountsTable.id, [...ids]),
          isNull(accountsTable.archivedAt),
          eq(accountsTable.type, 'crypto'),
        ),
      )
    const results = await this.valuate(accounts, 'none', now)
    return new Map(results.map((result) => [result.accountId, result]))
  }

  /**
   * "Actualiser les cours" (`force`), or the live step a page fires after
   * showing the stored values (`auto`, #381: the wallet's sync and the
   * prices only when due), then today's live value.
   */
  async refresh(
    accountId: string,
    now: Date = new Date(),
    mode: LiveRefreshMode = 'force',
  ): Promise<AccountHoldingsDto> {
    const account = await this.writableCryptoAccount(accountId)
    const [result] = await this.valuate([account], mode, now)
    return result
  }

  /**
   * "Synchroniser" (wallet accounts): reads the wallet on chain now, then
   * values the account. A failed sync keeps the last synced holdings and is
   * reported in `sync.failedAt`, never as an error.
   */
  async sync(
    accountId: string,
    now: Date = new Date(),
  ): Promise<AccountHoldingsDto> {
    const account = await this.writableCryptoAccount(accountId)
    if (account.cryptoSource !== 'wallet') {
      throw new BadRequestException('Only wallet accounts are synced')
    }
    if (!this.walletSync.enabled) {
      throw new BadRequestException('Wallet sync is disabled on this server')
    }
    await this.walletSync.syncNow(account.id, now)
    // « Actualiser » (#269): fresh balances, then fresh prices.
    const [result] = await this.valuate([account], 'force', now)
    return result
  }

  /**
   * Personal access tokens (#104, MCP `sync_crypto_holdings`) may only add
   * or replace hand-entered lines of a `manual`-source account: exchange and
   * wallet accounts are fed by their imports and syncs, and imported or
   * synced lines are never theirs to change. Called by the controller for
   * token requests, before `create` / `update`.
   */
  async assertTokenMayWrite(
    accountId: string,
    holdingId?: string,
  ): Promise<void> {
    const account = await this.cryptoAccount(accountId)
    if (account.cryptoSource !== 'manual') {
      throw new ForbiddenException(
        'Personal access tokens can only change the holdings of manual crypto accounts',
      )
    }
    if (holdingId === undefined) return
    const [row] = await this.db
      .select({ origin: h.origin })
      .from(h)
      .where(and(eq(h.id, holdingId), eq(h.accountId, accountId)))
      .limit(1)
    if (row && row.origin !== 'manual') {
      throw new ForbiddenException(
        'Personal access tokens cannot change imported or synced holdings',
      )
    }
  }

  async create(
    accountId: string,
    dto: SaveHoldingDto,
    now: Date = new Date(),
  ): Promise<HoldingDto> {
    const account = await this.writableCryptoAccount(accountId)
    assertNotWallet(account)
    const row = await this.unique(() =>
      this.editLines(account, now, async (tx) => {
        const [created] = await tx
          .insert(h)
          .values({ accountId, ...this.values(dto), origin: 'manual' })
          .returning()
        return created
      }),
    )
    await this.valuate([account], 'auto', now)
    return toHoldingDto(row)
  }

  async update(
    accountId: string,
    holdingId: string,
    dto: SaveHoldingDto,
    now: Date = new Date(),
  ): Promise<HoldingDto> {
    const account = await this.writableCryptoAccount(accountId)
    assertNotWallet(account)
    await this.manualHolding(accountId, holdingId)
    const row = await this.unique(() =>
      this.editLines(account, now, async (tx) => {
        const [updated] = await tx
          .update(h)
          .set({ ...this.values(dto), updatedAt: now })
          .where(
            and(
              eq(h.id, holdingId),
              eq(h.accountId, accountId),
              eq(h.origin, 'manual'),
            ),
          )
          .returning()
        return updated
      }),
    )
    if (!row) throw new NotFoundException('Holding not found')
    await this.valuate([account], 'auto', now)
    return toHoldingDto(row)
  }

  async remove(
    accountId: string,
    holdingId: string,
    now: Date = new Date(),
  ): Promise<void> {
    const account = await this.writableCryptoAccount(accountId)
    await this.manualHolding(accountId, holdingId)
    const deleted = await this.editLines(account, now, (tx) =>
      tx
        .delete(h)
        .where(
          and(
            eq(h.id, holdingId),
            eq(h.accountId, accountId),
            eq(h.origin, 'manual'),
          ),
        )
        .returning({ id: h.id }),
    )
    if (deleted.length === 0) throw new NotFoundException('Holding not found')
  }

  /**
   * Changes the lines typed by hand in one transaction; on a manual account
   * (#373), what rose or fell is then recorded as observed movements, an
   * arrival taking as its cost what the typed invested amounts of its asset
   * rose by (when every line of it has one), and the transfers are matched.
   */
  private async editLines<T>(
    account: Pick<SelectAccount, 'id' | 'cryptoSource'>,
    now: Date,
    write: (tx: Executor) => Promise<T>,
  ): Promise<T> {
    let observed = 0
    const result = await this.db.transaction(async (tx) => {
      if (account.cryptoSource !== 'manual') return write(tx)
      const before = await manualLines(tx, account.id)
      const written = await write(tx)
      const after = await manualLines(tx, account.id)
      const answers = boughtAnswers(before, after)
      observed = await this.costBasis.observe(
        tx,
        account.id,
        [...after].map(([assetId, line]) => ({
          assetId,
          symbol: line.symbol,
          quantity: formatQuantity(line.units),
        })),
        now,
        'manual_edit',
        answers,
      )
      return written
    })
    if (observed > 0) await this.costBasis.match()
    return result
  }

  settings(): CryptoSettingsDto {
    return {
      priceApiEnabled: this.prices.enabled,
      walletSyncEnabled: this.walletSync.enabled,
    }
  }

  /** Every non-archived crypto account, valued at the stored prices. */
  summary(now: Date = new Date()): Promise<CryptoSummaryDto> {
    return this.summarize('none', now)
  }

  /**
   * "Actualiser les cours" for every crypto account: one batched price
   * request, then today's live value of each account.
   */
  refreshAll(now: Date = new Date()): Promise<CryptoSummaryDto> {
    return this.summarize('force', now)
  }

  /**
   * The Crypto page (#295): every open crypto account's holdings summed per
   * asset, then the accounts with how fresh they are. From the database
   * only (#381): no price request, no chain read.
   */
  portfolio(now: Date = new Date()): Promise<CryptoPortfolioDto> {
    return this.buildPortfolio('none', now)
  }

  /**
   * The section's one « Actualiser » (#295, `force`): reads every wallet on
   * chain (when this server syncs wallets; each at most every 30 s), then
   * fresh prices for every account and today's live values. `auto` (#381) is
   * the live step the page fires after showing the stored values: the
   * wallets due a sync (waiting `BACKGROUND_SYNC_WAIT_MS` at most, the rest
   * going on in the background, `sync.syncing`) and the prices older than
   * the TTL.
   */
  async refreshPortfolio(
    now: Date = new Date(),
    mode: LiveRefreshMode = 'force',
  ): Promise<CryptoPortfolioDto> {
    if (mode === 'force' && this.walletSync.enabled) {
      const wallets = await this.db
        .select({ id: accountsTable.id })
        .from(accountsTable)
        .where(
          and(
            isNull(accountsTable.archivedAt),
            eq(accountsTable.type, 'crypto'),
            eq(accountsTable.cryptoSource, 'wallet'),
          ),
        )
      for (const wallet of wallets)
        await this.walletSync.syncNow(wallet.id, now)
    }
    return this.buildPortfolio(mode, now)
  }

  private async buildPortfolio(
    mode: RefreshMode,
    now: Date,
  ): Promise<CryptoPortfolioDto> {
    const { accounts, rows } = await this.valueOpenAccounts(mode, now)
    return portfolioDto(accounts, rows, {
      updated: await lastFed(this.db, accounts),
      priceApiEnabled: this.prices.enabled,
      walletSyncEnabled: this.walletSync.enabled,
    })
  }

  private async valueOpenAccounts(mode: RefreshMode, now: Date) {
    const accounts = await this.db
      .select()
      .from(accountsTable)
      .where(
        and(isNull(accountsTable.archivedAt), eq(accountsTable.type, 'crypto')),
      )
      .orderBy(
        asc(accountsTable.position),
        asc(accountsTable.createdAt),
        asc(accountsTable.id),
      )
    const rows = await this.valuate(accounts, mode, now)
    return { accounts, rows }
  }

  private async summarize(
    mode: RefreshMode,
    now: Date,
  ): Promise<CryptoSummaryDto> {
    const { accounts, rows } = await this.valueOpenAccounts(mode, now)

    const totals = summaryTotals(rows)
    return {
      accounts: rows.map((row, i) => ({
        ...row,
        name: accounts[i].name,
        institution: accounts[i].institution,
      })),
      totals,
      priceApiEnabled: this.prices.enabled,
      refreshFailed: rows.some((row) => row.refreshFailed),
    }
  }

  /**
   * A manual price: today's live values use it at once, and the daily close
   * takes it as the day's price when the price API is off or lacks the
   * asset (#366).
   */
  setManualPrice(
    assetId: string,
    priceEur: string,
    now: Date = new Date(),
  ): Promise<CryptoPriceDto> {
    return this.prices.setManualPrice(assetId, priceEur, now)
  }

  /**
   * Values the accounts at the stored prices (refreshed per `mode`): today's
   * live value of each open account whose holdings all have a price, never
   * stored (#366). What each account invested is the replay's (#373): the
   * cost of the coins it holds whose cost is known, carried across the
   * transfers between the owner's accounts, plus the euros waiting on an
   * exchange (in its value too); coins of unknown cost are named and left
   * out of the gain.
   */
  private async valuate(
    accounts: CryptoAccount[],
    mode: RefreshMode,
    now: Date,
  ): Promise<AccountHoldingsDto[]> {
    const ids = accounts.map((account) => account.id)
    // A valuation that refreshes prices first reads the wallets due a sync;
    // one that outlives the wait fetches the prices of what it found.
    if (mode !== 'none') {
      await this.walletSync.syncDue(ids, now, (late) =>
        this.pricesAfterSync(late, now),
      )
    }
    const syncStatuses = await this.walletSync.statuses(ids, now)
    const rows =
      accounts.length === 0
        ? []
        : await this.db
            .select()
            .from(h)
            .where(inArray(h.accountId, ids))
            .orderBy(asc(h.symbol), asc(h.location), asc(h.createdAt))
    const { quotes, refreshFailed } = await this.prices.quotes(
      rows.map((row) => row.assetId),
      mode,
      now,
    )
    const read: ValuationRead = {
      rows,
      quotes,
      refreshFailed,
      basis: await this.costBasis.load(),
      valued: await this.valuedAccounts(ids),
      syncStatuses,
      now,
      ttlMs: this.prices.ttlMs,
      priceApiEnabled: this.prices.enabled,
      refreshDue: (account, holdings) =>
        account.archivedAt === null &&
        ((account.cryptoSource === 'wallet' &&
          this.walletSync.syncDueFor(account.id, now)) ||
          this.prices.refreshDue(
            holdings.map((row) => row.assetId),
            quotes,
            now,
          )),
    }
    return accounts.map((account) => valueAccount(account, read))
  }

  /** Prices of the assets a background sync found (the next load shows them). */
  private async pricesAfterSync(
    accountIds: string[],
    now: Date,
  ): Promise<void> {
    if (accountIds.length === 0) return
    const rows = await this.db
      .selectDistinct({ assetId: h.assetId })
      .from(h)
      .where(inArray(h.accountId, accountIds))
    await this.prices.quotes(
      rows.map((row) => row.assetId),
      'auto',
      now,
    )
  }

  /** The accounts among `ids` that already have a stored value. */
  private async valuedAccounts(ids: readonly string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set()
    const rows = await this.db
      .selectDistinct({ accountId: s.accountId })
      .from(s)
      .where(inArray(s.accountId, [...ids]))
    return new Set(rows.map((row) => row.accountId))
  }

  private values(dto: SaveHoldingDto) {
    return {
      assetId: dto.assetId,
      symbol: dto.symbol.trim().toUpperCase(),
      name: dto.name,
      quantity: dto.quantity,
      location: dto.location ?? '',
      investedCents: dto.investedCents ?? null,
      note: dto.note ?? null,
    }
  }

  /**
   * Only lines typed by hand can be changed by hand: imported or synced lines
   * are replaced by the next import or sync.
   */
  private async manualHolding(accountId: string, holdingId: string) {
    const [row] = await this.db
      .select({ origin: h.origin })
      .from(h)
      .where(and(eq(h.id, holdingId), eq(h.accountId, accountId)))
      .limit(1)
    if (!row) throw new NotFoundException('Holding not found')
    if (row.origin !== 'manual') {
      throw new BadRequestException('Imported or synced holdings are read-only')
    }
  }

  private async unique<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write()
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          'This asset is already held at this location in the account',
        )
      }
      throw error
    }
  }

  private async cryptoAccount(accountId: string): Promise<AccountWithBalance> {
    const account = await this.accounts.findOne(accountId, this.db)
    if (account.type !== 'crypto') {
      throw new BadRequestException(
        'Holdings are only tracked on crypto accounts',
      )
    }
    return account
  }

  private async writableCryptoAccount(
    accountId: string,
  ): Promise<AccountWithBalance> {
    const account = await this.cryptoAccount(accountId)
    if (account.archivedAt) {
      throw new BadRequestException('Cannot change an archived account')
    }
    return account
  }
}
