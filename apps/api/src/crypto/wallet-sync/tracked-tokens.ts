import { eq } from 'drizzle-orm'
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js'
import type * as schema from '#/database/schema'
import { cryptoWalletTokensTable } from '#/database/schema'
import type {
  EvmChain,
  TokenContractProvider,
  TokenDeployment,
} from './chain-provider'
import { type ChainAsset, NATIVE_ASSET_IDS } from './chains'
import { TokenLookupError } from './sync-lines'
import { DAY_MS } from '#/common/durations'

type Db = PostgresJsDatabase<typeof schema>

/** Token deployments are looked up again after this long. */
const TOKEN_CACHE_TTL_MS = DAY_MS

export type Deployments = Partial<Record<EvmChain, TokenDeployment>>

/** A token a wallet sync reads, with its contract on each chain. */
export interface TrackedToken {
  asset: ChainAsset
  deployments: Deployments
}

/**
 * The tokens a wallet sync reads and where they are deployed (#269), the
 * price provider's answers cached a day (#973: split out of
 * `wallet-sync.service.ts`).
 */
export class TrackedTokens {
  private readonly cache = new Map<
    string,
    { at: number; byChain: Deployments }
  >()

  constructor(
    private readonly db: () => Db,
    private readonly provider: TokenContractProvider | null,
  ) {}

  /**
   * Tokens to read: those added with "Ajouter un jeton" (#269: manual lines
   * no longer make the sync read their asset), with their deployments per
   * chain: stored for a token added by its contract, looked up from the
   * price provider for one found by name.
   */
  async of(accountId: string): Promise<TrackedToken[]> {
    const added = await this.db()
      .select()
      .from(cryptoWalletTokensTable)
      .where(eq(cryptoWalletTokensTable.accountId, accountId))
    const result: TrackedToken[] = []
    const seen = new Set<string>()
    for (const token of added) {
      if (NATIVE_ASSET_IDS.has(token.assetId) || seen.has(token.assetId)) {
        continue
      }
      seen.add(token.assetId)
      const asset = {
        id: token.assetId,
        symbol: token.symbol,
        name: token.name,
      }
      if (token.chain && token.chain !== 'bitcoin' && token.contract) {
        result.push({
          asset,
          deployments: {
            [token.chain]: {
              address: token.contract,
              decimals: token.decimals ?? 0,
            },
          },
        })
        continue
      }
      const deployments = await this.deployments(token.assetId)
      if (deployments) result.push({ asset, deployments })
    }
    return result
  }

  /** Cached lookup; null when no lookup is possible (prices disabled). */
  async deployments(assetId: string): Promise<Deployments | null> {
    const cached = this.cache.get(assetId)
    const provider = this.provider
    if (cached && (!provider || Date.now() - cached.at < TOKEN_CACHE_TTL_MS)) {
      return cached.byChain
    }
    if (!provider) return null
    let byChain: Deployments
    try {
      byChain = await provider.tokenDeployments(assetId)
    } catch {
      throw new TokenLookupError()
    }
    this.cache.set(assetId, { at: Date.now(), byChain })
    return byChain
  }
}
