import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { AccountsService } from '#/accounts'
import { CryptoCostBasisService } from '#/crypto/cost-basis.service'
import { CryptoPricesService } from '#/crypto/crypto-prices.service'
import { CryptoService } from '#/crypto/crypto.service'
import { CryptoDailyCloseService } from '#/crypto/daily-close/crypto-daily-close.service'
import { DatabaseService } from '#/database/database.service'
import {
  accountsTable,
  cryptoImportsTable,
  cryptoMovementsTable,
  type SelectCryptoImport,
} from '#/database/schema'
import { FIAT_TICKERS, knownAsset } from './assets'
import {
  CRYPTO_PREVIEW_VERSION,
  type CryptoImportPreviewData,
  type CryptoPreviewRow,
  type PurchaseCost,
} from './crypto-import.types'
import { computeMovementHashes } from './dedupe'
import type {
  CommitCryptoImportDto,
  CryptoImportDto,
  DeleteCryptoImportResultDto,
} from './dto/crypto-import.dto'
import { computeHoldings } from './holdings'
import { linkNewCryptoTransfers } from './movement-links'
import type { PurchaseHistory } from './parsers/binance-purchases.parser'
import { parsePurchaseHistoryExport } from './parsers/detect'
import { matchCardPurchases, matchRecurringPlans } from './purchase-costs'
import { assertImportLineCap } from '#/imports'
import {
  type Db,
  type Executor,
  knownMappings,
  insertMovements,
  loadMovements,
  recomputeHoldings,
  resolveTickers,
  resolverOf,
  saveAliases,
  storedHashes,
  storedPurchases,
  type Tx,
  unmappedTickers,
} from './import-store'
import {
  EMPTY_PREVIEW,
  FORMATS_BY_PROVIDER,
  parseExport,
  savePreview,
  toDto,
  unknownOperations,
  WALLET_FORMATS,
} from './import-records'

export { MAX_ASSET_SEARCHES } from './import-store'
export { PENDING_CRYPTO_PREVIEW_TTL_MS } from './import-records'

const m = cryptoMovementsTable
const ci = cryptoImportsTable

export interface CryptoPreviewInput {
  accountId: string
  fileName: string
  buffer: Buffer
}

/**
 * Exchange exports (#128): upload → preview (nothing written but the pending
 * import) → commit (movements written, the account's imported holdings
 * recomputed, then valued) → optional undo.
 *
 * Holdings with origin `import` are replaced by every commit or undo; lines
 * typed by hand (`manual`) or synced are never touched. Never logs
 * quantities, values, labels or anything from the file.
 *
 * A Ledger Live history (#426) goes the same way into a wallet account, but
 * its holdings stay what the chain says: its operations are movements only,
 * and the wallet's observed movements are rewritten around them
 * (`CryptoCostBasisService.reconcileObserved`) so nothing counts twice.
 */
@Injectable()
export class CryptoImportsService {
  private readonly logger = new Logger(CryptoImportsService.name)

  private readonly costBasis: CryptoCostBasisService

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AccountsService) private readonly accounts: AccountsService,
    @Inject(CryptoPricesService) private readonly prices: CryptoPricesService,
    @Inject(CryptoService) private readonly crypto: CryptoService,
    @Inject(CryptoDailyCloseService)
    private readonly dailyClose: CryptoDailyCloseService,
    @Optional()
    @Inject(CryptoCostBasisService)
    costBasis?: CryptoCostBasisService,
  ) {
    this.costBasis = costBasis ?? new CryptoCostBasisService(database)
  }

  private get db(): Db {
    return this.database.db
  }

  async preview(
    input: CryptoPreviewInput,
    now: Date = new Date(),
  ): Promise<CryptoImportDto> {
    const account = await this.importAccount(input.accountId)
    const wallet = account.cryptoSource === 'wallet'
    assertImportLineCap(input.buffer)
    // A Binance purchase history gives costs, never movements (#904).
    const history = wallet ? null : parsePurchaseHistoryExport(input.buffer)
    if (history) {
      if (
        !FORMATS_BY_PROVIDER[account.cryptoProvider ?? 'other'].includes(
          'binance_csv',
        )
      ) {
        throw new BadRequestException(
          'This is a Binance purchase history; the account is not',
        )
      }
      return this.previewCosts(account.id, input, history, now)
    }
    const parsed = parseExport(account, input.buffer)

    const hashes = computeMovementHashes(parsed.format, parsed.movements)
    const stored = await storedHashes(this.db, account.id, hashes)
    const rows: CryptoPreviewRow[] = parsed.movements.map((movement, i) => ({
      ...movement,
      index: i,
      dedupeHash: hashes[i],
      status: stored.has(hashes[i]) ? 'duplicate' : 'new',
    }))

    const existing = await loadMovements(this.db, account.id)
    const tickers = new Set(
      [...rows, ...existing]
        .map((row) => row.asset)
        .filter((ticker) => !FIAT_TICKERS.has(ticker)),
    )
    const mappings = await resolveTickers(this.db, this.prices, [...tickers])
    const resolver = resolverOf(mappings)
    // A wallet's holdings are what the chain says, not its movements.
    const holdings = wallet
      ? []
      : computeHoldings(
          [...existing, ...rows.filter((row) => row.status === 'new')],
          resolver,
        )
    const preview: CryptoImportPreviewData = {
      version: CRYPTO_PREVIEW_VERSION,
      issues: parsed.issues,
      rows,
      mappings: [...mappings.values()],
      unmappedTickers: [...tickers].filter((t) => !mappings.has(t)).sort(),
      unknownOperations: unknownOperations(rows),
      holdings,
    }
    const newCount = rows.filter((row) => row.status === 'new').length

    return savePreview(
      this.db,
      {
        accountId: account.id,
        format: parsed.format,
        fileName: input.fileName,
        buffer: input.buffer,
        times: rows.map((row) => row.occurredAt),
        newCount,
        rowCount: rows.length,
        now,
      },
      preview,
    )
  }

  /**
   * Preview of a Binance purchase history (#904): the `Buy Crypto With Fiat`
   * lines of the account it gives a cost to (new), or that have it already
   * (duplicate); purchases with no line are listed as issues. Nothing is
   * written but the pending import.
   */
  private async previewCosts(
    accountId: string,
    input: CryptoPreviewInput,
    history: PurchaseHistory,
    now: Date,
  ): Promise<CryptoImportDto> {
    const stored = await storedPurchases(this.db, accountId)
    const match =
      history.format === 'binance_card'
        ? matchCardPurchases(history.purchases, stored)
        : matchRecurringPlans(history.plans, stored)
    const rows: CryptoPreviewRow[] = match.fills.map((fill, index) => ({
      lineNumber: fill.lineNumber,
      occurredAt: fill.movement.occurredAt,
      wallet: fill.movement.wallet,
      operation: fill.movement.operation,
      kind: 'buy',
      known: true,
      asset: fill.movement.asset,
      quantity: fill.movement.quantity,
      eurCents: fill.eurCents,
      sourceRef: null,
      index,
      dedupeHash: `cost:${fill.movement.id}`,
      status: fill.already ? 'duplicate' : 'new',
    }))
    const costs: PurchaseCost[] = match.fills
      .filter((fill) => !fill.already)
      .map((fill) => ({
        movementId: fill.movement.id,
        eurCents: fill.eurCents,
      }))

    // The holdings once the costs are written.
    const filled = new Map(costs.map((cost) => [cost.movementId, cost]))
    const existing = (await loadMovements(this.db, accountId)).map(
      (movement) => ({
        ...movement,
        eurCents: filled.get(movement.id!)?.eurCents ?? movement.eurCents,
      }),
    )
    const tickers = [
      ...new Set(existing.map((movement) => movement.asset)),
    ].filter((ticker) => !FIAT_TICKERS.has(ticker))
    const mappings = await knownMappings(this.db, tickers)
    const issues = [...history.issues, ...match.issues].sort(
      (a, b) => a.lineNumber - b.lineNumber,
    )
    const preview: CryptoImportPreviewData = {
      version: CRYPTO_PREVIEW_VERSION,
      issues,
      rows,
      mappings: [],
      unmappedTickers: [],
      unknownOperations: [],
      holdings: computeHoldings(existing, resolverOf(mappings)),
      costs,
    }
    return savePreview(
      this.db,
      {
        accountId,
        format: 'binance_csv',
        fileName: input.fileName,
        buffer: input.buffer,
        times: rows.map((row) => row.occurredAt),
        newCount: costs.length,
        rowCount: rows.length,
        now,
      },
      preview,
    )
  }

  async findOne(id: string): Promise<CryptoImportDto> {
    const [record] = await this.db.select().from(ci).where(eq(ci.id, id))
    if (!record) throw new NotFoundException('Import not found')
    return toDto(record)
  }

  /**
   * Writes the new movements in one database transaction (movements stored
   * by another import since the preview count as duplicates), saves the
   * price ids found or chosen for unknown tickers, recomputes the account's
   * imported holdings, then values the account.
   */
  async commit(
    id: string,
    dto: CommitCryptoImportDto,
    now: Date = new Date(),
  ): Promise<CryptoImportDto> {
    const record = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(ci)
        .where(eq(ci.id, id))
        .for('update')
      if (!current) throw new NotFoundException('Import not found')
      if (current.committedAt) {
        throw new ConflictException('This import was already committed')
      }
      const preview = current.preview
      if (preview?.version !== CRYPTO_PREVIEW_VERSION) {
        throw new ConflictException(
          'This preview is outdated: upload the file again',
        )
      }
      const account = await this.importAccount(current.accountId, tx)
      if (preview.costs) {
        return this.commitCosts(tx, current, preview, preview.costs, now)
      }
      const wallet = account.cryptoSource === 'wallet'
      // What the wallet's reads found, before the new movements (#426).
      const positions = wallet
        ? await this.costBasis.readPositions(tx, current.accountId)
        : null

      const choices = dto.assets ?? []
      for (const choice of choices) {
        if (!preview.unmappedTickers.includes(choice.ticker)) {
          throw new BadRequestException(
            `Ticker ${choice.ticker} needs no price id`,
          )
        }
      }
      await saveAliases(tx, [
        ...preview.mappings.filter((mapping) => !knownAsset(mapping.ticker)),
        ...choices.map((choice) => ({
          ...choice,
          symbol: choice.symbol.trim().toUpperCase(),
        })),
      ])

      const insertedIds = await insertMovements(
        tx,
        current,
        preview.rows.filter((row) => row.status === 'new'),
      )
      const inserted = insertedIds.length

      let holdings = preview.holdings
      let unmapped = preview.unmappedTickers
      if (wallet) {
        // The imported operations replace what the reads observed.
        if (positions) {
          await this.costBasis.reconcileObserved(
            tx,
            current.accountId,
            positions,
            now,
          )
        }
        unmapped = await unmappedTickers(tx, current.accountId)
      } else {
        const recomputed = await recomputeHoldings(tx, current.accountId, now)
        holdings = recomputed.holdings
        unmapped = recomputed.unmapped
        // Withdrawals to the Ledger, deposits from it (#296).
        await linkNewCryptoTransfers(
          tx,
          current.accountId,
          insertedIds,
          recomputed.mappings,
        )
        await tx
          .update(accountsTable)
          .set({ cryptoSyncedAt: now, updatedAt: now })
          .where(eq(accountsTable.id, current.accountId))
      }
      // The two sides of each transfer (#373), by hash first (#426).
      await this.costBasis.match(tx)
      // The movements are the record now: the preview is dropped, like a bank
      // import's; the answer still gives the holdings after the import.
      const [updated] = await tx
        .update(ci)
        .set({
          committedAt: now,
          insertedCount: inserted,
          duplicateCount: current.rowCount - inserted,
          preview: null,
          updatedAt: now,
        })
        .where(eq(ci.id, id))
        .returning()
      return {
        ...updated,
        preview: { ...preview, rows: [], holdings, unmappedTickers: unmapped },
      }
    })
    await this.valuate(record.accountId, now)
    return toDto(record)
  }

  /**
   * Discards a pending import, or undoes a committed one: its movements are
   * deleted and the imported holdings recomputed.
   */
  async remove(
    id: string,
    now: Date = new Date(),
  ): Promise<DeleteCryptoImportResultDto> {
    const result = await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select({
          id: ci.id,
          accountId: ci.accountId,
          format: ci.format,
          committedAt: ci.committedAt,
          preview: ci.preview,
        })
        .from(ci)
        .where(eq(ci.id, id))
        .for('update')
      if (!current) throw new NotFoundException('Import not found')
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(m)
        .where(eq(m.importId, id))
      const wallet =
        !!current.committedAt && WALLET_FORMATS.includes(current.format)
      const positions = wallet
        ? await this.costBasis.readPositions(tx, current.accountId)
        : null
      if (current.committedAt && current.preview?.costs) {
        // The costs it gave are taken back (#904), unless changed since.
        for (const cost of current.preview.costs) {
          await tx
            .update(m)
            .set({ eurCents: null, updatedAt: now })
            .where(
              and(
                eq(m.id, cost.movementId),
                eq(m.accountId, current.accountId),
                eq(m.eurCents, cost.eurCents),
              ),
            )
        }
      }
      await tx.delete(ci).where(eq(ci.id, id))
      if (wallet) {
        // The reads explain again what the operations did.
        if (positions) {
          await this.costBasis.reconcileObserved(
            tx,
            current.accountId,
            positions,
            now,
          )
          await this.costBasis.match(tx)
        }
      } else if (current.committedAt) {
        await recomputeHoldings(tx, current.accountId, now)
      }
      return {
        accountId: current.accountId,
        committed: !!current.committedAt,
        count,
      }
    })
    if (result.committed) await this.valuate(result.accountId, now)
    return { deletedMovements: result.count }
  }

  /**
   * Writes the costs of a purchase history (#904) on the lines that still
   * have none, then recomputes the holdings. The written costs stay on the
   * import, so undoing it takes them back.
   */
  private async commitCosts(
    tx: Tx,
    current: SelectCryptoImport,
    preview: CryptoImportPreviewData,
    costs: PurchaseCost[],
    now: Date,
  ) {
    const written: PurchaseCost[] = []
    for (const cost of costs) {
      const updated = await tx
        .update(m)
        .set({ eurCents: cost.eurCents, updatedAt: now })
        .where(
          and(
            eq(m.id, cost.movementId),
            eq(m.accountId, current.accountId),
            isNull(m.eurCents),
          ),
        )
        .returning({ id: m.id })
      if (updated.length > 0) written.push(cost)
    }
    const recomputed = await recomputeHoldings(tx, current.accountId, now)
    const [updated] = await tx
      .update(ci)
      .set({
        committedAt: now,
        insertedCount: written.length,
        duplicateCount: current.rowCount - written.length,
        preview: { ...EMPTY_PREVIEW, costs: written },
        updatedAt: now,
      })
      .where(eq(ci.id, current.id))
      .returning()
    return {
      ...updated,
      preview: {
        ...preview,
        rows: [],
        holdings: recomputed.holdings,
        unmappedTickers: recomputed.unmapped,
      },
    }
  }

  /**
   * Rebuilds the account's daily values from its movements (#366, in the
   * background), then fetches today's prices of its assets; a failure never
   * fails the import.
   */
  private async valuate(accountId: string, now: Date) {
    this.dailyClose.requestRebuild(accountId)
    try {
      // In a savepoint: a failure leaves the import's transaction usable.
      await this.database.db.transaction(() =>
        this.crypto.refresh(accountId, now),
      )
    } catch (error) {
      this.logger.warn(
        `Valuation after an import failed (${(error as Error).name})`,
      )
    }
  }

  /** An exchange account (its exports) or a wallet (Ledger Live, #426). */
  private async importAccount(accountId: string, executor?: Executor) {
    const account = await this.accounts.findOne(accountId, executor ?? this.db)
    if (
      account.type !== 'crypto' ||
      (account.cryptoSource !== 'exchange' && account.cryptoSource !== 'wallet')
    ) {
      throw new BadRequestException(
        'Exports can only be imported into an exchange or wallet crypto account',
      )
    }
    if (account.archivedAt) {
      throw new BadRequestException('Cannot change an archived account')
    }
    return account
  }
}
