import { and, eq, inArray, max } from 'drizzle-orm'
import type { DatabaseService } from '#/database/database.service'
import {
  cryptoHoldingsTable,
  cryptoImportsTable,
  type SelectAccount,
} from '#/database/schema'
import { sumRealised } from './crypto-costs'
import type { AccountHoldingsDto, HoldingsTotalsDto } from './dto/crypto.dto'
import type { CryptoPortfolioDto } from './dto/crypto-portfolio.dto'
import { aggregatePortfolio } from './portfolio'

/**
 * The Crypto page and the crypto summary, built from the valued accounts
 * (#295, #381) (#973: split out of `crypto.service.ts`).
 */

type Db = DatabaseService['db']
const h = cryptoHoldingsTable

type PortfolioAccount = Pick<
  SelectAccount,
  'id' | 'name' | 'institution' | 'cryptoSource' | 'cryptoProvider'
>

/** What the page says besides the accounts. */
interface PortfolioExtra {
  /** When each exchange or manual account was last fed (`lastFed`). */
  updated: Map<string, Date>
  priceApiEnabled: boolean
  walletSyncEnabled: boolean
}

/** Every open crypto account's holdings summed per asset, then the accounts. */
export function portfolioDto(
  accounts: readonly PortfolioAccount[],
  rows: readonly AccountHoldingsDto[],
  extra: PortfolioExtra,
): CryptoPortfolioDto {
  const { assets, totals } = aggregatePortfolio(
    rows.map((row, i) => ({
      accountId: row.accountId,
      name: accounts[i].name,
      lines: row.holdings,
      costs: new Map(row.costs.map((cost) => [cost.assetId, cost])),
      fiatCents: row.totals.fiatCents,
    })),
  )
  const realised = sumRealised(rows.map((row) => row.realised))
  let pricesAt: string | null = null
  for (const row of rows) {
    for (const holding of row.holdings) {
      const at = holding.priceFetchedAt
      if (at !== null && (pricesAt === null || at > pricesAt)) pricesAt = at
    }
  }
  return {
    assets,
    totals: { ...totals, realised },
    accounts: rows.map((row, i) => {
      const account = accounts[i]
      const source = account.cryptoSource
      return {
        accountId: row.accountId,
        name: account.name,
        institution: account.institution,
        source,
        provider: account.cryptoProvider,
        valueCents: row.totals.valueCents,
        holdingCount: row.holdings.length,
        missingPriceCount: row.totals.missingPriceCount,
        updatedAt:
          source === 'wallet'
            ? (row.sync?.syncedAt ?? null)
            : (extra.updated.get(account.id)?.toISOString() ?? null),
        sync: row.sync,
      }
    }),
    priceApiEnabled: extra.priceApiEnabled,
    walletSyncEnabled: extra.walletSyncEnabled,
    refreshFailed: rows.some((row) => row.refreshFailed),
    pricesAt,
    valued: rows.some((row) => row.snapshot !== null),
    refreshDue: rows.some((row) => row.refreshDue),
  }
}

/**
 * When each exchange's last export was committed and each manual
 * account's last line was edited (wallets: their sync, read elsewhere).
 */
export async function lastFed(
  db: Db,
  accounts: readonly Pick<SelectAccount, 'id' | 'cryptoSource'>[],
): Promise<Map<string, Date>> {
  const result = new Map<string, Date>()
  const exchanges = accounts
    .filter((account) => account.cryptoSource === 'exchange')
    .map((account) => account.id)
  const others = accounts
    .filter((account) => account.cryptoSource !== 'exchange')
    .map((account) => account.id)
  if (exchanges.length > 0) {
    const rows = await db
      .select({
        accountId: cryptoImportsTable.accountId,
        at: max(cryptoImportsTable.committedAt),
      })
      .from(cryptoImportsTable)
      .where(inArray(cryptoImportsTable.accountId, exchanges))
      .groupBy(cryptoImportsTable.accountId)
    for (const row of rows) if (row.at) result.set(row.accountId, row.at)
  }
  if (others.length > 0) {
    const rows = await db
      .select({ accountId: h.accountId, at: max(h.updatedAt) })
      .from(h)
      .where(and(inArray(h.accountId, others), eq(h.origin, 'manual')))
      .groupBy(h.accountId)
    for (const row of rows) if (row.at) result.set(row.accountId, row.at)
  }
  return result
}

/** The totals of every account of the summary. */
export function summaryTotals(
  rows: readonly AccountHoldingsDto[],
): HoldingsTotalsDto {
  let invested = 0
  let investedKnown = rows.length > 0
  const totals: HoldingsTotalsDto = {
    valueCents: 0,
    investedCents: null,
    gainCents: null,
    missingPriceCount: 0,
    staleCount: 0,
    withoutInvestedCount: 0,
    unknown: [],
    fiatCents: 0,
  }
  for (const row of rows) {
    totals.valueCents += row.totals.valueCents
    totals.missingPriceCount += row.totals.missingPriceCount
    totals.staleCount += row.totals.staleCount
    totals.withoutInvestedCount += row.totals.withoutInvestedCount
    totals.unknown.push(...row.totals.unknown)
    totals.fiatCents += row.totals.fiatCents
    if (row.totals.investedCents === null) investedKnown = false
    else invested += row.totals.investedCents
  }
  if (investedKnown) {
    totals.investedCents = invested
    if (totals.missingPriceCount === 0) {
      totals.gainCents = totals.valueCents - invested
    }
  }
  return totals
}
