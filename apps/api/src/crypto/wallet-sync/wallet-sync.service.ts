import { Inject, Injectable, Logger, Optional } from '@nestjs/common'
import { and, eq, getTableColumns, inArray, isNull, sql } from 'drizzle-orm'
import { DatabaseService } from '#/database/database.service'
import { ownModuleIsOn } from '#/database/request-scope/module-switches'
import {
  accountsTable,
  cryptoWalletKeysTable,
  type SelectCryptoWalletKey,
} from '#/database/schema'
import type {
  CryptoChain,
  DerivableAddressType,
} from '#/database/schema/domain-enums'
import { CryptoCostBasisService } from '../cost-basis.service'
import { BitcoinAddressDeriver } from './bitcoin-derivation'
import { type BitcoinRead, BitcoinReader } from './bitcoin-reader'
import { BitcoinScanStore, type ScanSummary } from './bitcoin-scan'
import {
  type BitcoinChainProvider,
  ChainProviderError,
  type EvmChain,
  type EvmChainProvider,
  type EvmTokenInfo,
  type TokenContractProvider,
} from './chain-provider'
import { ChainReader, type ChainsRead } from './chain-reader'
import { ProviderBackoff } from './provider-backoff'
import {
  failureReason,
  mergeLines,
  replaceSyncLines,
  sleep,
  type SyncFailure,
  waitAtMost,
} from './sync-lines'
import { TrackedTokens } from './tracked-tokens'

export { MAX_INLINE_WAIT_MS, PASS_MAX_AGE_MS } from './bitcoin-reader'
export { mergeLines, type SyncFailure } from './sync-lines'

/** Nest token of the `WalletSyncOptions` object. */
export const WALLET_SYNC_OPTIONS = Symbol('WALLET_SYNC_OPTIONS')

export interface WalletSyncOptions {
  /** Chain endpoints; both null when `WALLET_SYNC_ENABLED` is off. */
  bitcoin: BitcoinChainProvider | null
  evm: EvmChainProvider | null
  /** Token contracts lookup (the price provider); null when prices are off. */
  tokens: TokenContractProvider | null
  /** A wallet is synced again automatically at most this often. */
  intervalMs: number
  /** Consecutive unused addresses that end a Bitcoin branch scan (BIP44). */
  gapLimit?: number
  /** Injected in tests; a timer otherwise. */
  sleep?: (ms: number) => Promise<void>
  /** Page loads wait this long for a sync (`BACKGROUND_SYNC_WAIT_MS`). */
  backgroundWaitMs?: number
}

export const DEFAULT_GAP_LIMIT = 20
/** "Synchroniser" asks the chains again at most this often per wallet. */
export const FORCE_SYNC_MIN_INTERVAL_MS = 30_000
/**
 * Page loads wait at most this long for the syncs they start; a longer one
 * (a Bitcoin scan paced at one request per second) goes on in the
 * background and its lines show on the next load.
 */
export const BACKGROUND_SYNC_WAIT_MS = 5_000

const k = cryptoWalletKeysTable
const a = accountsTable

/** A chain the latest sync could not read (its last lines are kept). */
export interface ChainFailure {
  chain: CryptoChain
  reason: SyncFailure
  /** End of the chain endpoint's rate-limit backoff, if one is running. */
  retryAt: Date | null
}

export interface WalletSyncStatus {
  enabled: boolean
  syncedAt: Date | null
  failedAt: Date | null
  /**
   * Chains the latest sync since the server started could not read (empty
   * when unknown, e.g. after a restart).
   */
  failedChains: ChainFailure[]
  /** When every failed chain may be asked again (latest backoff end). */
  retryAt: Date | null
  /** A sync of this account is running (in the background, #381). */
  syncing: boolean
}

/**
 * Who asked: a page load (valuation) spares the Bitcoin endpoint, the owner
 * pressing "Synchroniser" does not.
 */
type SyncMode = 'background' | 'foreground'

/**
 * Self-custody wallet sync: reads the balances of a wallet account's public
 * keys on their chains and replaces the account's `sync` holding lines (one
 * per asset and chain, the chain label as location). Manual lines are never
 * touched. Each chain is read on its own: a chain that fails keeps its last
 * synced lines while the others are replaced, and the failure is recorded so
 * they show as stale; it never fails the request.
 *
 * Rate limits (HTTP 429) start a backoff per endpoint (`ProviderBackoff`:
 * `Retry-After`, else exponential, capped), during which that chain is not
 * asked at all, whether the sync comes from a page load or "Synchroniser".
 *
 * Privacy: the endpoints receive public addresses (the single addresses
 * saved, and those derived locally from the extended keys: when the owner
 * asks to detect an xpub's type, the first receive address of each type) and
 * token contracts, nothing else. Logs carry the chain id, the failure reason
 * and line counts only: never a key, an address, a URL or a quantity.
 */
@Injectable()
export class WalletSyncService {
  private readonly logger = new Logger(WalletSyncService.name)
  private readonly deriver = new BitcoinAddressDeriver()
  private readonly scans = new BitcoinScanStore(() => this.database.db)
  /** Last attempt per account (epoch ms), successful or not. */
  private readonly attempts = new Map<string, number>()
  private readonly inFlight = new Map<string, Promise<void>>()
  /** Rate-limit backoff per chain endpoint (Esplora, each EVM RPC). */
  private readonly backoff = new ProviderBackoff<CryptoChain>()
  /** Chains the latest sync of each account could not read. */
  private readonly failures = new Map<string, Map<CryptoChain, SyncFailure>>()
  /** Tokens the syncs read and where they are deployed. */
  private readonly tokens: TrackedTokens
  /** Reads each chain of a sync on its own. */
  private readonly chains: ChainReader

  // Explicit tokens: esbuild-based runners (tsx, used by the spec generator)
  // drop the reflected type of a parameter next to a decorated one.
  private readonly costBasis: CryptoCostBasisService

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(WALLET_SYNC_OPTIONS) private readonly options: WalletSyncOptions,
    @Optional()
    @Inject(CryptoCostBasisService)
    costBasis?: CryptoCostBasisService,
  ) {
    this.costBasis = costBasis ?? new CryptoCostBasisService(database)
    this.tokens = new TrackedTokens(() => this.database.db, options.tokens)
    this.chains = new ChainReader({
      backoff: this.backoff,
      logger: this.logger,
      evm: options.evm,
      tokens: this.tokens,
    })
  }

  /** Whether this server reads `chain` at all (its endpoint configured). */
  private reads(chain: CryptoChain): boolean {
    return chain === 'bitcoin'
      ? this.options.bitcoin !== null
      : (this.options.evm?.chains.includes(chain) ?? false)
  }

  get enabled(): boolean {
    return this.options.bitcoin !== null || this.options.evm !== null
  }

  private get db() {
    return this.database.db
  }

  private get gapLimit(): number {
    return this.options.gapLimit ?? DEFAULT_GAP_LIMIT
  }

  /**
   * Before a valuation: syncs the open wallet accounts among `accountIds`
   * whose last attempt is older than the interval. Syncs that outlive
   * `BACKGROUND_SYNC_WAIT_MS` go on in the background and call `onLate` with
   * their accounts once done, so their new lines get valued (#269).
   */
  async syncDue(
    accountIds: readonly string[],
    now: Date,
    onLate?: (accountIds: string[]) => Promise<void>,
  ): Promise<void> {
    if (!this.enabled || accountIds.length === 0) return
    const wallets = await this.db
      .select({ id: a.id })
      .from(a)
      .where(
        and(
          inArray(a.id, [...accountIds]),
          eq(a.cryptoSource, 'wallet'),
          isNull(a.archivedAt),
        ),
      )
    const due = wallets.filter(({ id }) => this.syncDueFor(id, now))
    if (due.length === 0) return
    const work = (async () => {
      for (const { id } of due) await this.run(id, now, 'background')
    })()
    const finished = await waitAtMost(
      work,
      this.options.backgroundWaitMs ?? BACKGROUND_SYNC_WAIT_MS,
    )
    if (!finished && onLate) {
      void work
        .then(() =>
          this.database.outsideRequest(() => onLate(due.map(({ id }) => id))),
        )
        .catch((error: unknown) => {
          const name = error instanceof Error ? error.name : 'unknown'
          this.logger.error(
            `Valuation after a background sync failed (${name})`,
          )
        })
    }
  }

  /**
   * The sync while the owner is away (#749), run by the nightly crypto
   * close as the owner (`asOwner`), without their data key: the open wallet
   * accounts whose every key has the owner's « adresse au niveau 1 » copy
   * (`sync_key`) and that are due; none while Crypto is off (#983). Returns
   * how many were synced.
   */
  async syncAway(now: Date): Promise<number> {
    if (!this.enabled || !(await ownModuleIsOn(this.db, 'crypto'))) return 0
    const rows = await this.db
      .select({
        accountId: k.accountId,
        away: sql<boolean>`${k.syncKey} is not null`,
      })
      .from(k)
      .innerJoin(a, eq(a.id, k.accountId))
      .where(and(eq(a.cryptoSource, 'wallet'), isNull(a.archivedAt)))
    const accounts = new Map<string, boolean>()
    for (const row of rows) {
      accounts.set(
        row.accountId,
        (accounts.get(row.accountId) ?? true) && row.away,
      )
    }
    let synced = 0
    for (const [accountId, away] of accounts) {
      if (!away || !this.syncDueFor(accountId, now)) continue
      await this.run(accountId, now, 'background')
      synced += 1
    }
    return synced
  }

  /**
   * Whether `syncDue` would read this wallet account (#381): sync on, no
   * sync running, the last attempt older than the interval. Memory only.
   */
  syncDueFor(accountId: string, now: Date): boolean {
    if (!this.enabled || this.inFlight.has(accountId)) return false
    const last = this.attempts.get(accountId)
    return last === undefined || now.getTime() - last >= this.options.intervalMs
  }

  /**
   * "Synchroniser": syncs the wallet now, unless it was tried less than
   * `FORCE_SYNC_MIN_INTERVAL_MS` ago (the stored result is kept then).
   */
  async syncNow(accountId: string, now: Date): Promise<void> {
    if (!this.enabled) return
    const last = this.attempts.get(accountId)
    if (
      !this.inFlight.has(accountId) &&
      last !== undefined &&
      now.getTime() - last < FORCE_SYNC_MIN_INTERVAL_MS
    ) {
      return
    }
    await this.run(accountId, now, 'foreground')
  }

  /** Last complete Bitcoin scans of the keys (what each address type found). */
  scanSummaries(
    keyIds: readonly string[],
  ): Promise<Map<string, ScanSummary[]>> {
    return this.scans.summaries(keyIds)
  }

  /** Sync state of the wallet accounts among `accountIds`. */
  async statuses(
    accountIds: readonly string[],
    now: Date = new Date(),
  ): Promise<Map<string, WalletSyncStatus>> {
    if (accountIds.length === 0) return new Map()
    const rows = await this.db
      .select({
        id: a.id,
        syncedAt: a.cryptoSyncedAt,
        failedAt: a.cryptoSyncFailedAt,
      })
      .from(a)
      .where(and(inArray(a.id, [...accountIds]), eq(a.cryptoSource, 'wallet')))
    return new Map(
      rows.map((row) => {
        const failedChains = this.failedChains(row.id, now)
        const retryAt = failedChains.reduce<Date | null>(
          (latest, failure) =>
            failure.retryAt && (!latest || failure.retryAt > latest)
              ? failure.retryAt
              : latest,
          null,
        )
        return [
          row.id,
          {
            enabled: this.enabled,
            syncedAt: row.syncedAt,
            failedAt: row.failedAt,
            // In memory only, and stale once a sync read every chain.
            failedChains: row.failedAt ? failedChains : [],
            retryAt: row.failedAt ? retryAt : null,
            syncing: this.inFlight.has(row.id),
          },
        ]
      }),
    )
  }

  private failedChains(accountId: string, now: Date): ChainFailure[] {
    const failed = this.failures.get(accountId)
    if (!failed) return []
    return [...failed].map(([chain, reason]) => {
      const until = this.backoff.until(chain, now.getTime())
      return { chain, reason, retryAt: until === null ? null : new Date(until) }
    })
  }

  /**
   * After the keys or tokens of a wallet change: its next sync (automatic
   * or "Synchroniser") reads the chains again at once.
   */
  invalidate(accountId: string): void {
    this.attempts.delete(accountId)
  }

  /**
   * What a token contract says of itself on a chain (#269): `disabled` when
   * the server does not read that chain, `unavailable` when its endpoint
   * fails or is backing off, null when no token is deployed there.
   */
  async tokenInfo(
    chain: EvmChain,
    contract: string,
  ): Promise<EvmTokenInfo | null | 'disabled' | 'unavailable'> {
    const evm = this.options.evm
    if (!evm || !evm.chains.includes(chain)) return 'disabled'
    if (this.backoff.until(chain, Date.now()) !== null) return 'unavailable'
    try {
      return await evm.tokenInfo(chain, contract)
    } catch (error) {
      if (
        error instanceof ChainProviderError &&
        error.reason === 'rate_limited'
      ) {
        this.backoff.rateLimited(chain, Date.now(), error.retryAfterMs)
      }
      this.logger.warn(
        `Token lookup failed on ${chain} (${failureReason(error)})`,
      )
      return 'unavailable'
    }
  }

  /**
   * Whether an asset is a token deployed on a supported EVM chain; null when
   * it cannot be told (sync or prices disabled, lookup failed).
   */
  async isEvmToken(assetId: string): Promise<boolean | null> {
    try {
      const deployments = await this.tokens.deployments(assetId)
      return deployments === null ? null : Object.keys(deployments).length > 0
    } catch {
      return null
    }
  }

  /**
   * One sync per account at a time; a concurrent caller waits for it. Never
   * rejects: a background sync may outlive the request that started it.
   */
  private run(accountId: string, now: Date, mode: SyncMode): Promise<void> {
    const running = this.inFlight.get(accountId)
    if (running) return running
    this.attempts.set(accountId, now.getTime())
    // Outside the request's transaction, as its user (#559): it may outlive
    // the request, and its progress is kept even when it fails (#557).
    const run = this.database
      .outsideRequest(() => this.sync(accountId, now, mode))
      .catch((error: unknown) => {
        // The error class only: a database error carries bound values.
        const name = error instanceof Error ? error.name : 'unknown'
        this.logger.error(`Wallet sync failed (${name})`)
      })
      .finally(() => this.inFlight.delete(accountId))
    this.inFlight.set(accountId, run)
    return run
  }

  private async sync(
    accountId: string,
    now: Date,
    mode: SyncMode,
  ): Promise<void> {
    const keys = await this.keysOf(accountId)
    const { lines, read, failed } = await this.readChains(accountId, keys, {
      now,
      mode,
    })
    this.failures.set(accountId, failed)
    if (failed.size > 0 && read.size === 0) {
      await this.db
        .update(a)
        .set({ cryptoSyncFailedAt: now, updatedAt: now })
        .where(eq(a.id, accountId))
      return
    }
    const rows = mergeLines(lines)
    const complete = this.readEverything(keys, { lines, read, failed })
    let observed = 0
    await this.db.transaction(async (tx) => {
      // Lines of the chains that failed stay as last synced.
      await replaceSyncLines(tx, {
        accountId,
        rows,
        failed: [...failed.keys()],
        now,
      })
      if (complete) {
        observed = await this.costBasis.observe(
          tx,
          accountId,
          rows.map((row) => ({
            assetId: row.asset.id,
            symbol: row.asset.symbol,
            quantity: row.quantity,
          })),
          now,
          'wallet_sync',
        )
      }
    })
    if (observed > 0) await this.costBasis.match()
    this.logger.log(
      `Wallet synced: ${rows.length} holding line(s)` +
        (failed.size > 0
          ? `, ${failed.size} chain(s) kept from the last sync`
          : ''),
    )
  }

  /**
   * Only a read of every chain of every key says what rose or fell (#373):
   * a failed or partial read records no movement.
   */
  private readEverything(
    keys: readonly SelectCryptoWalletKey[],
    { read, failed }: ChainsRead,
  ): boolean {
    return (
      failed.size === 0 &&
      keys.length > 0 &&
      keys.every((key) =>
        key.chains.every((chain) => read.has(chain) || !this.reads(chain)),
      )
    )
  }

  /**
   * The account's keys, each read from its « adresse au niveau 1 » copy
   * when the owner chose it (#749: readable without their data key), else
   * from the key itself (under their key once they moved: a request of
   * theirs only).
   */
  private async keysOf(accountId: string): Promise<SelectCryptoWalletKey[]> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { publicKey, ...columns } = getTableColumns(k)
    const rows = await this.db
      .select(columns)
      .from(k)
      .where(eq(k.accountId, accountId))
    const missing = rows.filter((row) => row.syncKey === null)
    const own =
      missing.length === 0
        ? new Map<string, string>()
        : new Map(
            (
              await this.db
                .select({ id: k.id, publicKey: k.publicKey })
                .from(k)
                .where(
                  inArray(
                    k.id,
                    missing.map((row) => row.id),
                  ),
                )
            ).map((row) => [row.id, row.publicKey]),
          )
    return rows.map((row) => ({
      ...row,
      publicKey: row.syncKey ?? own.get(row.id)!,
    }))
  }

  /**
   * Balances of every key on every chain, chain by chain: a chain whose
   * endpoint fails (or is backing off after a rate limit) is reported in
   * `failed` and the others are still read.
   */
  private async readChains(
    accountId: string,
    keys: SelectCryptoWalletKey[],
    at: { now: Date; mode: SyncMode },
  ): Promise<ChainsRead> {
    const result: ChainsRead = { lines: [], read: new Set(), failed: new Map() }
    await this.readBitcoin(result, keys, { accountId, ...at })
    await this.chains.readEvm(result, keys, { accountId, now: at.now })
    return result
  }

  /** The Bitcoin keys, resuming the scans a failed read left. */
  private async readBitcoin(
    result: ChainsRead,
    keys: SelectCryptoWalletKey[],
    at: { accountId: string; now: Date; mode: SyncMode },
  ): Promise<void> {
    const provider = this.options.bitcoin
    const bitcoinKeys = keys.filter(
      (key) => key.family === 'bitcoin' && key.chains.includes('bitcoin'),
    )
    if (!provider || bitcoinKeys.length === 0) return
    const ctx: BitcoinRead = {
      now: at.now,
      freshSince: this.freshSince(at.accountId, at.now, at.mode),
      waited: false,
      waitedMs: 0,
      addresses: 0,
    }
    const reader = new BitcoinReader({
      provider,
      scans: this.scans,
      deriver: this.deriver,
      gapLimit: this.gapLimit,
      sleep: this.options.sleep ?? sleep,
      logger: this.logger,
      saveAddressTypes: (keyId, types) => this.saveAddressTypes(keyId, types),
    })
    await this.chains.read(result, 'bitcoin', {
      now: at.now,
      read: () => reader.readKeys(bitcoinKeys, ctx),
      waitedMs: () => ctx.waitedMs,
    })
  }

  /** Detected address types of an `xpub`, kept on its key. */
  private async saveAddressTypes(
    keyId: string,
    types: DerivableAddressType[],
  ): Promise<void> {
    await this.db
      .update(k)
      .set({
        addressTypes: types,
        detectAddressTypes: false,
        updatedAt: new Date(),
      })
      .where(eq(k.id, keyId))
  }

  /**
   * Scans completed since this are reused as they are: on page loads, those
   * under `intervalMs` old; on "Synchroniser", only while resuming a Bitcoin
   * read that failed (a healthy one reads every key again).
   */
  private freshSince(
    accountId: string,
    now: Date,
    mode: SyncMode,
  ): Date | null {
    const since = new Date(now.getTime() - this.options.intervalMs)
    if (mode === 'background') return since
    return this.failures.get(accountId)?.has('bitcoin') ? since : null
  }
}
