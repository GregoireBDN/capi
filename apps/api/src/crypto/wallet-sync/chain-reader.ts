import type { Logger } from '@nestjs/common'
import type { SelectCryptoWalletKey } from '#/database/schema'
import type { CryptoChain } from '#/database/schema/domain-enums'
import {
  ChainProviderError,
  type EvmChain,
  type EvmChainProvider,
} from './chain-provider'
import { EVM_CHAINS, EVM_NATIVE_DECIMALS } from './chains'
import type { ProviderBackoff } from './provider-backoff'
import {
  failureReason,
  type Line,
  seconds,
  type SyncFailure,
} from './sync-lines'
import type { TrackedToken, TrackedTokens } from './tracked-tokens'

/** What one sync read: lines of the chains read, failures of the others. */
export interface ChainsRead {
  lines: Line[]
  read: Set<CryptoChain>
  failed: Map<CryptoChain, SyncFailure>
}

export interface ChainReaderDeps {
  /** Rate-limit backoff per chain endpoint (Esplora, each EVM RPC). */
  backoff: ProviderBackoff<CryptoChain>
  /** The wallet sync's logger (chain ids, reasons and counts only). */
  logger: Logger
  evm: EvmChainProvider | null
  tokens: TrackedTokens
}

/**
 * Reads the chains of one sync, each on its own: a chain whose endpoint
 * fails or backs off is reported in `failed` and keeps its last lines
 * (#973: split out of `wallet-sync.service.ts`).
 */
export class ChainReader {
  constructor(private readonly deps: ChainReaderDeps) {}

  /** The EVM keys on each chain read, with the tokens added to the wallet. */
  async readEvm(
    result: ChainsRead,
    keys: SelectCryptoWalletKey[],
    at: { accountId: string; now: Date },
  ): Promise<void> {
    const evm = this.deps.evm
    const evmKeys = keys.filter((key) => key.family === 'evm')
    const evmChains = [
      ...new Set(
        evmKeys.flatMap((key) =>
          key.chains.filter(
            (chain): chain is EvmChain =>
              chain !== 'bitcoin' && (evm?.chains.includes(chain) ?? false),
          ),
        ),
      ),
    ]
    if (!evm || evmChains.length === 0) return
    let tokens: TrackedToken[]
    try {
      tokens = await this.deps.tokens.of(at.accountId)
    } catch (error) {
      // Which chains the tokens are on is unknown: none is replaced.
      const reason = failureReason(error)
      for (const chain of evmChains) this.failed(result, { chain, reason })
      return
    }
    for (const chain of evmChains) {
      const holders = evmKeys.filter((key) => key.chains.includes(chain))
      await this.read(result, chain, {
        now: at.now,
        read: () => readEvmChain(evm, chain, { keys: holders, tokens }),
      })
    }
  }

  /**
   * Reads one chain unless its endpoint is backing off; a rate limit starts
   * (or lengthens) the backoff, a successful read ends it.
   */
  async read(
    result: ChainsRead,
    chain: CryptoChain,
    job: {
      now: Date
      read: () => Promise<Line[]>
      /** Time the read spent waiting inline, before the backoff starts. */
      waitedMs?: () => number
    },
  ): Promise<void> {
    const at = job.now.getTime()
    const until = this.deps.backoff.until(chain, at)
    if (until !== null) {
      this.deps.logger.log(
        `Wallet sync skipped ${chain}: rate limited, next attempt in ${seconds(until - at)} s`,
      )
      result.failed.set(chain, 'rate_limited')
      return
    }
    try {
      result.lines.push(...(await job.read()))
      result.read.add(chain)
      this.deps.backoff.succeeded(chain)
    } catch (error) {
      const reason = failureReason(error)
      const from = at + (job.waitedMs?.() ?? 0)
      const retryAt =
        error instanceof ChainProviderError && reason === 'rate_limited'
          ? this.deps.backoff.rateLimited(chain, from, error.retryAfterMs)
          : null
      this.failed(result, {
        chain,
        reason,
        backoffMs: retryAt && retryAt - from,
      })
    }
  }

  failed(
    result: ChainsRead,
    failure: {
      chain: CryptoChain
      reason: SyncFailure
      backoffMs?: number | null
    },
  ): void {
    const { chain, reason, backoffMs = null } = failure
    result.failed.set(chain, reason)
    this.deps.logger.warn(
      `Wallet sync failed on ${chain} (${reason})` +
        (backoffMs === null
          ? ''
          : `, next attempt in ${seconds(backoffMs)} s`) +
        '; keeping its last synced holdings',
    )
  }
}

/** Native and token balances of the keys on one EVM chain. */
async function readEvmChain(
  evm: EvmChainProvider,
  chain: EvmChain,
  of: {
    keys: readonly SelectCryptoWalletKey[]
    tokens: readonly TrackedToken[]
  },
): Promise<Line[]> {
  const onChain = of.tokens.flatMap((token) => {
    const deployment = token.deployments[chain]
    return deployment ? [{ asset: token.asset, deployment }] : []
  })
  const lines: Line[] = []
  for (const key of of.keys) {
    const balances = await evm.balances(
      chain,
      key.publicKey,
      onChain.map((token) => ({ address: token.deployment.address })),
    )
    lines.push({
      asset: EVM_CHAINS[chain].native,
      chain,
      units: balances.native,
      decimals: EVM_NATIVE_DECIMALS,
    })
    onChain.forEach((token, i) =>
      lines.push({
        asset: token.asset,
        chain,
        units: balances.tokens[i],
        decimals: token.deployment.decimals,
      }),
    )
  }
  return lines
}
