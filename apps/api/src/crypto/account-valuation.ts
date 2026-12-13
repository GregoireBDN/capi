import type { SelectAccount, SelectCryptoHolding } from '#/database/schema'
import { parisToday } from '#/common/calendar'
import { toUnits } from './cost-basis'
import { cryptoInvestedNow, type LoadedCostBasis } from './cost-basis.service'
import {
  allocateCosts,
  assetCosts,
  hasKnownCost,
  realisedGains,
} from './crypto-costs'
import { syncStatusDto, toHoldingDto } from './crypto-dtos'
import type {
  AccountHoldingsDto,
  AssetCostDto,
  HoldingsTotalsDto,
  ValuationSnapshotDto,
} from './dto/crypto.dto'
import { type Quote, type Valuation, valuateHoldings } from './valuation'
import type { WalletSyncStatus } from './wallet-sync/wallet-sync.service'

/**
 * Today's live value of one crypto account, from what the valuation read
 * (#366, #373) (#973: split out of `crypto.service.ts`).
 */

export type CryptoAccount = Pick<
  SelectAccount,
  'id' | 'name' | 'institution' | 'archivedAt' | 'cryptoSource'
>

/** What one valuation read, for every account it values. */
export interface ValuationRead {
  /** The holding lines of every account valued. */
  rows: SelectCryptoHolding[]
  quotes: Map<string, Quote>
  refreshFailed: boolean
  basis: LoadedCostBasis
  /** The accounts that already have a stored value. */
  valued: Set<string>
  syncStatuses: Map<string, WalletSyncStatus>
  now: Date
  ttlMs: number
  priceApiEnabled: boolean
  /** What a live refresh would do now (#381), known without asking. */
  refreshDue: (
    account: CryptoAccount,
    holdings: readonly SelectCryptoHolding[],
  ) => boolean
}

/** An account's totals over its asset costs and euros on an exchange. */
function accountTotals(
  costs: readonly AssetCostDto[],
  valuation: Valuation,
  fiatCents: number,
): HoldingsTotalsDto {
  const unknown = costs
    .filter((cost) => toUnits(cost.unknownQuantity) > 0n)
    .map(({ assetId, symbol, unknownQuantity }) => ({
      assetId,
      symbol,
      quantity: unknownQuantity,
    }))
  const known = costs.filter(hasKnownCost)
  const investedCents =
    known.length === 0 && fiatCents === 0
      ? null
      : known.reduce((sum, cost) => sum + cost.costCents, 0) + fiatCents
  return {
    valueCents: valuation.totals.valueCents + fiatCents,
    investedCents,
    gainCents:
      investedCents === null || !valuation.complete
        ? null
        : known.reduce((sum, cost) => sum + (cost.gainCents ?? 0), 0),
    missingPriceCount: valuation.totals.missingPriceCount,
    staleCount: valuation.totals.staleCount,
    withoutInvestedCount: unknown.length,
    unknown,
    fiatCents,
  }
}

/**
 * Today's value as a snapshot, when the account is open and fully priced.
 * A first value of 0 € (lines at 0, nothing synced yet) is no value: the
 * account stays "not valued yet" until it holds some (#207).
 */
function snapshotOf(
  account: CryptoAccount,
  totals: HoldingsTotalsDto,
  state: { held: boolean; complete: boolean; valued: boolean; today: string },
): ValuationSnapshotDto | null {
  if (account.archivedAt !== null || !state.held || !state.complete) {
    return null
  }
  if (totals.valueCents === 0 && !state.valued) return null
  return {
    date: state.today,
    valueCents: totals.valueCents,
    contributionsCents: totals.investedCents,
  }
}

/**
 * Values one account at the stored prices. What it invested is the
 * replay's (#373): the cost of the coins it holds whose cost is known,
 * carried across the transfers between the owner's accounts, plus the
 * euros waiting on an exchange (in its value too); coins of unknown cost
 * are named and left out of the gain.
 */
export function valueAccount(
  account: CryptoAccount,
  read: ValuationRead,
): AccountHoldingsDto {
  const today = parisToday(read.now)
  const holdings = read.rows.filter((row) => row.accountId === account.id)
  const pools = new Map(
    (read.basis.pools.get(account.id) ?? []).map((pool) => [
      pool.assetId,
      pool,
    ]),
  )
  // Lines read from an export or a chain take their share of their
  // asset's cost; a line typed by hand keeps its own.
  const lineCosts = allocateCosts(holdings, pools)
  const lines = holdings.map((row) =>
    row.origin === 'manual'
      ? row
      : { ...row, investedCents: lineCosts.get(row.id) ?? null },
  )
  const valuation = valuateHoldings(lines, read.quotes, read.now, read.ttlMs)
  const fiatCents =
    cryptoInvestedNow(read.basis, account.id, read.now)?.fiatCents ?? 0
  const costs = assetCosts(lines, valuation.holdings, pools)
  const totals = accountTotals(costs, valuation, fiatCents)
  return {
    accountId: account.id,
    holdings: lines.map((row, i) => {
      const value = valuation.holdings[i]
      return {
        ...toHoldingDto(row),
        priceEur: value.quote?.priceEur ?? null,
        priceSource: value.quote?.source ?? null,
        priceFetchedAt: value.quote?.fetchedAt.toISOString() ?? null,
        priceChange24hPercent: value.quote?.change24hPercent ?? null,
        priceStale: value.priceStale,
        valueCents: value.valueCents,
        gainCents: value.gainCents,
      }
    }),
    totals,
    complete: valuation.complete,
    snapshot: snapshotOf(account, totals, {
      held: holdings.length > 0 || fiatCents > 0,
      complete: valuation.complete,
      valued: read.valued.has(account.id),
      today,
    }),
    priceApiEnabled: read.priceApiEnabled,
    refreshFailed: read.refreshFailed,
    sync: syncStatusDto(read.syncStatuses.get(account.id)),
    refreshDue: read.refreshDue(account, holdings),
    costs,
    realised: realisedGains(read.basis, account.id, today),
  }
}
