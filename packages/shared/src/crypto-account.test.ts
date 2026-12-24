import { describe, expect, it } from 'vitest'
import {
  changePeriodText,
  chartRanges,
  costLines,
  groupHoldings,
  historyPoints,
  holdingDetails,
  holdingStatus,
  holdingTitle,
  monthsBefore,
  rowAmount,
  rowGain,
  shownRange,
  walletStatus,
} from './crypto-account'
import type { HistoryPoint, HoldingLine } from './crypto-account'

const point = (date: string, valueCents: number): HistoryPoint => ({
  id: date,
  date,
  valueCents,
  contributionsCents: null,
})

describe('historyPoints (#366)', () => {
  it('ends with the live value of today', () => {
    expect(
      historyPoints({
        snapshots: [point('2026-11-04', 100), point('2026-11-05', 110)],
        live: {
          date: '2026-11-06',
          valueCents: 120,
          contributionsCents: 90,
        },
      }).map((p) => [p.date, p.valueCents, p.contributionsCents]),
    ).toEqual([
      ['2026-11-04', 100, null],
      ['2026-11-05', 110, null],
      ['2026-11-06', 120, 90],
    ])
  })

  it('keeps the stored values alone without a live one', () => {
    const snapshots = [point('2026-11-04', 100)]
    expect(historyPoints({ snapshots, live: null })).toBe(snapshots)
  })
})

let id = 0
function line(overrides: Partial<HoldingLine>): HoldingLine {
  id += 1
  return {
    id: `h-${id}`,
    assetId: 'bitcoin',
    symbol: 'BTC',
    name: 'Bitcoin',
    quantity: '0.5',
    location: 'Bitcoin',
    origin: 'sync',
    priceEur: '60000',
    priceFetchedAt: '2026-11-19T08:00:00.000Z',
    priceStale: false,
    valueCents: 3_000_000,
    gainCents: null,
    ...overrides,
  }
}

const eth = { assetId: 'ethereum', symbol: 'ETH', name: 'Ethereum' }

describe('groupHoldings', () => {
  it('sums one asset across its chains, exactly, largest line first', () => {
    const assets = groupHoldings([
      line({ ...eth, quantity: '0.1', location: 'Arbitrum', valueCents: 100 }),
      line({ ...eth, quantity: '0.2', location: 'Ethereum', valueCents: 200 }),
    ])
    expect(assets).toHaveLength(1)
    expect(assets[0].quantity).toBe('0.3')
    expect(assets[0].valueCents).toBe(300)
    expect(assets[0].lines.map((l) => l.location)).toEqual([
      'Ethereum',
      'Arbitrum',
    ])
  })

  it('orders priced assets by value, then those without a price', () => {
    const assets = groupHoldings([
      line({
        assetId: 'erc20.x',
        symbol: 'ZZZ',
        priceEur: null,
        valueCents: null,
      }),
      line({ ...eth, valueCents: 500 }),
      line({ valueCents: 900 }),
    ])
    expect(assets.map((asset) => asset.symbol)).toEqual(['BTC', 'ETH', 'ZZZ'])
  })
})

describe('a holding line', () => {
  it('says where it is held, its quantity and where it comes from', () => {
    const held = line({ location: 'Ledger', origin: 'manual' })
    expect(holdingTitle(held)).toBe('Ledger')
    expect(holdingTitle(line({}))).toBe('Bitcoin')
    expect(holdingDetails(held, true)).toBe('0,5 BTC · à la main')
    expect(holdingDetails(line({ origin: 'import' }), true)).toBe(
      '0,5 BTC · importé',
    )
    expect(holdingDetails(held, false)).toBe('0,5 BTC')
  })

  it('ends with the gain, or why there is no value', () => {
    expect(holdingStatus(line({ gainCents: 1200 }), false)).toEqual({
      text: '+12,00\u00a0€',
      tone: 'good',
    })
    expect(holdingStatus(line({ gainCents: -250_000 }), false)?.tone).toBe(
      'bad',
    )
    expect(holdingStatus(line({ priceEur: null }), false)).toEqual({
      text: 'cours inconnu',
      tone: 'warn',
    })
    expect(
      holdingStatus(line({ assetId: 'erc20.x', priceEur: null }), false),
    ).toEqual({ text: 'sans cours', tone: 'muted' })
    expect(holdingStatus(line({ priceStale: true }), false)?.text).toBe(
      'non à jour',
    )
    expect(holdingStatus(line({ priceStale: true }), true)).toBeNull()
  })

  it('drops the cents from 1 000 €', () => {
    expect(rowAmount(99_999)).toBe('999,99\u00a0€')
    expect(rowAmount(287_149)).toBe('2\u202f871\u00a0€')
    expect(rowGain(287_149)).toBe('+2\u202f871\u00a0€')
  })
})

describe('costLines (#373)', () => {
  it('says the cost and the result, then the coins of unknown cost', () => {
    expect(
      costLines({
        symbol: 'BTC',
        costCents: 1_500_000,
        unknownQuantity: '0.1',
        gainCents: 200_000,
      }),
    ).toEqual([
      'Prix de revient 15\u202f000,00\u00a0€ · résultat +2\u202f000,00\u00a0€',
      'dont 0,1 BTC sans coût connu',
    ])
    expect(
      costLines({
        symbol: 'BTC',
        costCents: 0,
        unknownQuantity: '0.1',
        gainCents: null,
      }),
    ).toEqual(['Prix de revient inconnu : à préciser'])
  })
})

describe('walletStatus (#294)', () => {
  const now = new Date('2026-11-06T10:00:00Z')
  const base = {
    holdings: [],
    totals: { staleCount: 0, missingPriceCount: 0 },
    priceApiEnabled: true,
    refreshDue: false,
    refreshFailed: false,
    sync: {
      enabled: true,
      syncedAt: '2026-11-06T09:57:00.000Z',
      failedAt: null,
      failedChains: [],
      retryAt: null,
      syncing: false,
    },
  }
  const idle = { refreshing: false, live: false, now }

  it('says when the balances were read', () => {
    expect(walletStatus(base, idle)).toEqual({
      freshness: { kind: 'read', text: 'Soldes lus il y a 3 min' },
      failed: null,
      chains: [],
      stale: null,
      missing: null,
    })
  })

  it('says what is being read in place of the freshness', () => {
    expect(walletStatus(base, { ...idle, refreshing: true }).freshness).toEqual(
      { kind: 'busy', text: 'Lecture des chaînes…' },
    )
    expect(walletStatus(base, { ...idle, live: true }).freshness.text).toBe(
      'Actualisation des cours…',
    )
  })

  it('names each chain not read, stale prices and missing ones', () => {
    const status = walletStatus(
      {
        ...base,
        refreshFailed: true,
        totals: { staleCount: 1, missingPriceCount: 2 },
        sync: {
          ...base.sync,
          failedAt: '2026-11-06T09:59:00.000Z',
          failedChains: [
            { chain: 'polygon', reason: 'timeout', retryAt: null },
          ],
        },
      },
      idle,
    )
    expect(status.chains).toEqual(['Polygon : délai dépassé'])
    expect(status.stale).toMatch(/^Cours non actualisés/)
    expect(status.missing).toMatch(/^2 actifs sans cours connu/)
  })

  it('says a server that does not read the chains', () => {
    expect(walletStatus({ ...base, sync: null }, idle).freshness.kind).toBe(
      'off',
    )
  })
})

describe('chart ranges', () => {
  it('goes back by calendar months, clamped to the month end', () => {
    expect(monthsBefore('2026-11-19', 6)).toBe('2026-05-19')
    expect(monthsBefore('2026-08-31', 6)).toBe('2026-02-28')
    expect(monthsBefore('2026-01-15', 12)).toBe('2025-01-15')
  })

  it('offers only the ranges that show more than the shorter one', () => {
    const today = '2026-11-19'
    expect(chartRanges([], today)).toEqual([])
    expect(chartRanges([{ date: '2026-09-01' }], today)).toEqual([])
    expect(chartRanges([{ date: '2026-03-01' }], today)).toEqual(['6m', 'all'])
    expect(chartRanges([{ date: '2025-01-01' }], today)).toEqual([
      '6m',
      '1y',
      'all',
    ])
    expect(shownRange(['6m', 'all'], '1y')).toBe('6m')
    expect(shownRange([], '1y')).toBe('all')
  })
})

describe('changePeriodText (#413)', () => {
  it('is as short as it can say it', () => {
    expect(changePeriodText('2026-11-05', '2026-11-06', '2026')).toBe(
      'depuis hier',
    )
    expect(changePeriodText('2026-09-30', '2026-10-31', '2026')).toBe(
      'en un mois',
    )
    expect(changePeriodText('2026-09-30', '2026-11-06', '2026')).toBe(
      'depuis le 30 sept.',
    )
  })
})
