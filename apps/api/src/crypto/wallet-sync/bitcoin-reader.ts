import type { Logger } from '@nestjs/common'
import type { SelectCryptoWalletKey } from '#/database/schema'
import {
  type BitcoinAddressType,
  DERIVABLE_ADDRESS_TYPES,
  type DerivableAddressType,
} from '#/database/schema/domain-enums'
import { checkPublicKey } from '../wallet-keys/public-key'
import { effectiveAddressTypes } from '../wallet-keys/wallet-keys.repository'
import type { BitcoinAddressDeriver } from './bitcoin-derivation'
import {
  type AddressRead,
  type BitcoinScanStore,
  pendingIndices,
  readInPass,
  type ScanBranch,
  type ScanState,
  scanTotal,
  stateKey,
} from './bitcoin-scan'
import {
  type BitcoinAddressState,
  type BitcoinChainProvider,
  ChainProviderError,
} from './chain-provider'
import { BITCOIN_ASSET, BITCOIN_DECIMALS } from './chains'
import { type Line, seconds } from './sync-lines'
import { HOUR_MS } from '#/common/durations'

/**
 * A rate limit asking to wait at most this long pauses the Bitcoin scan and
 * resumes it, once per sync (#268); without `Retry-After`, the pause is
 * `DEFAULT_RATE_LIMIT_PAUSE_MS`. A second one, or a longer wait, fails the
 * chain and starts the backoff.
 */
const MAX_INLINE_WAIT_MS = 60_000
const DEFAULT_RATE_LIMIT_PAUSE_MS = 10_000
/** An unfinished Bitcoin pass older than this starts over. */
const PASS_MAX_AGE_MS = 6 * HOUR_MS

/** State of the Bitcoin read of one sync. */
export interface BitcoinRead {
  now: Date
  /** Scans completed after this are not read again (null: all are). */
  freshSince: Date | null
  /** The one inline wait of the sync was spent. */
  waited: boolean
  /** Time spent waiting inline (the backoff starts after it). */
  waitedMs: number
  /** Addresses read (logged as a count). */
  addresses: number
}

export interface BitcoinReaderDeps {
  provider: BitcoinChainProvider
  scans: BitcoinScanStore
  deriver: BitcoinAddressDeriver
  /** Consecutive unused addresses that end a branch scan (BIP44). */
  gapLimit: number
  sleep: (ms: number) => Promise<void>
  /** The wallet sync's logger (counts and chain ids only). */
  logger: Logger
  /** Stores the detected address types of a key. */
  saveAddressTypes: (
    keyId: string,
    types: DerivableAddressType[],
  ) => Promise<void>
}

/** One address type of a key; `single` is the one address of a plain key. */
interface ScanTarget {
  key: SelectCryptoWalletKey
  type: BitcoinAddressType
  single?: string[]
}

type RecordRead = (
  branch: ScanBranch,
  index: number,
  state: BitcoinAddressState,
) => void

/** One branch of a pass. */
interface BranchJob {
  target: ScanTarget
  scan: ScanState
  start: Date
  branch: ScanBranch
  record: RecordRead
}

/** Start of the pass to continue, or `now` for a new one. */
function passStart(scan: ScanState, now: Date): Date {
  const started = scan.passStartedAt
  if (
    started === null ||
    started.getTime() > now.getTime() ||
    now.getTime() - started.getTime() > PASS_MAX_AGE_MS
  ) {
    return now
  }
  return started
}

/** A complete scan recent enough to be reused as it is. */
function fresh(scan: ScanState, since: Date | null): boolean {
  return (
    since !== null &&
    scan.passStartedAt === null &&
    scan.completedAt !== null &&
    scan.completedAt.getTime() >= since.getTime()
  )
}

/**
 * The Bitcoin read of a wallet sync (#268): confirmed balances of its keys,
 * scanned address by address and resumable (#973: split out of
 * `wallet-sync.service.ts`).
 */
export class BitcoinReader {
  constructor(private readonly deps: BitcoinReaderDeps) {}

  /** One line per key; the addresses read are kept when it fails. */
  async readKeys(
    keys: readonly SelectCryptoWalletKey[],
    ctx: BitcoinRead,
  ): Promise<Line[]> {
    const lines: Line[] = []
    try {
      for (const key of keys) {
        lines.push({
          asset: BITCOIN_ASSET,
          chain: 'bitcoin',
          units: await this.readKey(key, ctx),
          decimals: BITCOIN_DECIMALS,
        })
      }
    } catch (error) {
      if (ctx.addresses > 0) {
        this.deps.logger.log(
          `Wallet sync kept ${ctx.addresses} Bitcoin address(es) read before failing; the next attempt resumes there`,
        )
      }
      throw error
    }
    return lines
  }

  /**
   * Confirmed balance of a Bitcoin key: a single address is a scan of one
   * address; an extended key is scanned in each of its address types
   * (detected first when the owner asked for it).
   */
  private async readKey(
    key: SelectCryptoWalletKey,
    ctx: BitcoinRead,
  ): Promise<bigint> {
    const check = checkPublicKey(key.publicKey)
    if (!check.ok || check.family !== 'bitcoin') {
      throw new ChainProviderError('malformed')
    }
    if (check.format === 'address') {
      return this.scan(
        { key, type: check.addressType, single: [check.publicKey] },
        ctx,
      )
    }
    const types =
      effectiveAddressTypes(key) ?? (await this.detectAddressTypes(key, ctx))
    let total = 0n
    for (const type of types) {
      if (type === 'taproot') continue
      total += await this.scan({ key, type }, ctx)
    }
    return total
  }

  /**
   * Address types of an `xpub` whose owner asked to detect them: the types
   * whose first receive address has history, stored on the key. None yet (an
   * unused account): nothing is stored, the next sync tries again. The
   * addresses read count as the start of each type's scan.
   */
  private async detectAddressTypes(
    key: SelectCryptoWalletKey,
    ctx: BitcoinRead,
  ): Promise<DerivableAddressType[]> {
    const addresses = DERIVABLE_ADDRESS_TYPES.map(
      (type) => this.deps.deriver.derive(key.publicKey, type, 0, 0, 1)[0],
    )
    let states: BitcoinAddressState[]
    for (;;) {
      try {
        states = await this.deps.provider.addressStates(addresses)
        break
      } catch (error) {
        await this.waitInline(error, ctx)
      }
    }
    if (states.length !== addresses.length) {
      throw new ChainProviderError('malformed')
    }
    ctx.addresses += addresses.length
    for (const [i, type] of DERIVABLE_ADDRESS_TYPES.entries()) {
      const scan = await this.deps.scans.load(key.id, type)
      await this.startPass(scan, ctx.now)
      await this.deps.scans.save(scan.id, [
        { branch: 0, index: 0, ...states[i], readAt: ctx.now },
      ])
    }
    const used = DERIVABLE_ADDRESS_TYPES.filter((_, i) => states[i].used)
    if (used.length > 0) await this.deps.saveAddressTypes(key.id, used)
    return used
  }

  /** The pass to continue, or a new one, recorded on the scan. */
  private async startPass(scan: ScanState, now: Date): Promise<Date> {
    const start = passStart(scan, now)
    if (start !== scan.passStartedAt) {
      await this.deps.scans.startPass(scan.id, start)
    }
    return start
  }

  /**
   * Balance of a key in one address type (#268), from its stored scan: a
   * fresh complete scan is reused as it is; otherwise the pass (resumed, or
   * new) reads, on each branch, the used addresses and the gap window after
   * the last used one, skipping what it already read. Every address read is
   * stored, also when the pass is cut short, so the next attempt resumes. A
   * single address (`single`) is a pass over that one address.
   */
  private async scan(target: ScanTarget, ctx: BitcoinRead): Promise<bigint> {
    const scan = await this.deps.scans.load(target.key.id, target.type)
    if (fresh(scan, ctx.freshSince)) return scanTotal(scan)
    const start = await this.startPass(scan, ctx.now)
    const reads = new Map<string, AddressRead>()
    const record: RecordRead = (branch, index, state) => {
      const at = stateKey(branch, index)
      const read = { branch, index, ...state, readAt: ctx.now }
      if (!reads.has(at)) ctx.addresses++
      scan.states.set(at, read)
      reads.set(at, read)
    }
    try {
      for (const branch of target.single ? ([0] as const) : ([0, 1] as const)) {
        await this.readBranch({ target, scan, start, branch, record }, ctx)
      }
    } finally {
      await this.deps.scans.save(scan.id, [...reads.values()])
    }
    await this.deps.scans.complete(scan.id, ctx.now)
    return scanTotal(scan)
  }

  /** Reads a branch until nothing is left to read in the pass. */
  private async readBranch(job: BranchJob, ctx: BitcoinRead): Promise<void> {
    for (;;) {
      const todo = this.todo(job)
      if (todo.length === 0) return
      const addresses = job.target.single ?? this.addressesAt(job, todo)
      try {
        const states = await this.deps.provider.addressStates(
          addresses,
          (i, state) => job.record(job.branch, todo[i], state),
        )
        if (states.length !== addresses.length) {
          throw new ChainProviderError('malformed')
        }
        states.forEach((state, i) => job.record(job.branch, todo[i], state))
      } catch (error) {
        await this.waitInline(error, ctx)
      }
    }
  }

  /** Indices of the branch still to read in this pass. */
  private todo(job: BranchJob): number[] {
    if (job.target.single) {
      return readInPass(job.scan.states.get(stateKey(0, 0)), job.start)
        ? []
        : [0]
    }
    return pendingIndices(
      job.scan.states,
      job.branch,
      job.start,
      this.deps.gapLimit,
    )
  }

  /** Derived addresses of a branch at the given indices (sorted). */
  private addressesAt(job: BranchJob, indices: readonly number[]): string[] {
    const type = job.target.type
    if (type === 'taproot') throw new ChainProviderError('malformed')
    const all = this.deps.deriver.derive(
      job.target.key.publicKey,
      type,
      job.branch,
      0,
      indices[indices.length - 1] + 1,
    )
    return indices.map((index) => all[index])
  }

  /**
   * After a failed read: waits out a rate limit once per sync when it asks
   * for at most `MAX_INLINE_WAIT_MS` (the scan then resumes), else rethrows.
   */
  private async waitInline(error: unknown, ctx: BitcoinRead): Promise<void> {
    if (
      ctx.waited ||
      !(error instanceof ChainProviderError) ||
      error.reason !== 'rate_limited'
    ) {
      throw error
    }
    const wait = error.retryAfterMs ?? DEFAULT_RATE_LIMIT_PAUSE_MS
    if (wait > MAX_INLINE_WAIT_MS) throw error
    ctx.waited = true
    this.deps.logger.log(
      `Wallet sync paused on bitcoin: rate limited, resuming in ${seconds(wait)} s`,
    )
    await this.deps.sleep(wait)
    ctx.waitedMs += wait
  }
}
