import { describe, expect, it } from 'vitest'
import {
  afterSteps,
  lastImportDay,
  placementsDelta,
  readLately,
  statementStep,
  walletChanges,
} from './sync-all'

const HOUR = 3_600_000

describe('readLately', () => {
  it('holds for an hour after a read', () => {
    expect(readLately(1_000, 1_000 + HOUR - 1)).toBe(true)
    expect(readLately(1_000, 1_000 + HOUR)).toBe(false)
  })

  it('never held when nothing was read', () => {
    expect(readLately(0, 10)).toBe(false)
  })
})

describe('lastImportDay', () => {
  const wallet = (cryptoSyncedAt: string | null, archivedAt = null) => ({
    cryptoSource: 'wallet',
    cryptoSyncedAt,
    archivedAt,
  })

  it('is the latest of a bank read, a wallet read and this device', () => {
    expect(
      lastImportDay(
        Date.parse('2026-12-20T10:00:00Z'),
        [
          { source: 'bank_connection', createdAt: '2026-12-24T23:30:00Z' },
          { source: 'csv', createdAt: '2026-12-26T10:00:00Z' },
        ],
        [wallet('2026-12-22T10:00:00Z')],
      ),
      // 23:30 UTC is the next day in Paris.
    ).toBe('2026-12-25')
  })

  it('is nothing before a first read', () => {
    expect(lastImportDay(0, [], [wallet(null)])).toBeNull()
  })
})

describe('walletChanges', () => {
  const account = (
    accountId: string,
    valueCents: number,
    source = 'wallet',
  ) => ({
    accountId,
    name: accountId,
    source,
    valueCents,
  })

  it('says how far each wallet moved, the others left out', () => {
    expect(
      walletChanges(
        [account('ledger', 10_000), account('binance', 500, 'exchange')],
        [
          account('ledger', 12_500),
          account('binance', 900, 'exchange'),
          account('new', 300),
        ],
      ),
    ).toEqual([
      { name: 'ledger', valueCents: 12_500, deltaCents: 2_500 },
      { name: 'new', valueCents: 300, deltaCents: 0 },
    ])
  })
})

describe('the steps of a read of everything', () => {
  const placements = [
    { name: 'Ledger', valueCents: 100, deltaCents: 40 },
    { name: 'Trezor', valueCents: 100, deltaCents: -15 },
  ]

  it('leaves out a step with nothing to show', () => {
    expect(afterSteps({ unchanged: [], placements })).toEqual(['placements'])
    expect(afterSteps({ unchanged: ['Courant'], placements: [] })).toEqual([
      'unchanged',
    ])
  })

  it('counts a statement among all the steps', () => {
    const sync = { statements: 2, after: { unchanged: ['Livret'], placements } }
    expect(statementStep(sync, 1)).toEqual({ at: 1, total: 4 })
    expect(statementStep(sync, 0)).toEqual({ at: 2, total: 4 })
    expect(statementStep(null, 0)).toBeNull()
  })

  it('adds up what the placements moved by', () => {
    expect(placementsDelta(placements)).toBe(25)
  })
})
