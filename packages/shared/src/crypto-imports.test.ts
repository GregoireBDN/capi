import { describe, expect, it } from 'vitest'
import {
  exportFileRefusal,
  exportRefusal,
  lineList,
  periodText,
  readCoins,
  readSummary,
  readWarnings,
} from './crypto-imports'
import type { ReadExport } from './crypto-imports'

const read = (change: Partial<ReadExport> = {}): ReadExport => ({
  format: 'kraken_csv',
  periodStart: '2025-01-10T09:00:00.000Z',
  periodEnd: '2025-02-07T09:00:00.000Z',
  counts: { new: 12, duplicates: 0, issues: 0 },
  issues: [],
  unknownOperations: [],
  holdings: [],
  ...change,
})
const coin = (
  symbol: string,
  quantity: string,
  status: 'ok' | 'negative' | 'unmapped' = 'ok',
) => ({ symbol, name: null, quantity, status })

describe('a picked file', () => {
  it('is a CSV of 5 MB at most, the .zip opened first', () => {
    expect(exportFileRefusal({ name: 'a.csv', size: 10 })).toBeNull()
    expect(exportFileRefusal({ name: 'a', type: 'text/csv' })).toBeNull()
    expect(exportFileRefusal({ name: 'a.zip' })).toMatch(/\.zip/)
    expect(exportFileRefusal({ name: 'a.pdf' })).toMatch(/\.csv/)
    expect(exportFileRefusal({ name: 'a.csv', size: 6e6 })).toMatch(/5 Mo/)
  })
})

describe('exportRefusal', () => {
  const said = (apiMessage: string, status = 400) =>
    exportRefusal({ status, apiMessage })

  it('names the platform a file comes from', () => {
    expect(said('This is a Crypto.com export; the account is not')).toBe(
      'C’est un export Crypto.com : à déposer dans le compte Crypto.com',
    )
    expect(
      said('This is a Binance purchase history; the account is not'),
    ).toMatch(/export Binance/)
    expect(said('This is a Ledger Live export; the account is not')).toMatch(
      /compte Ledger/,
    )
  })

  it('says the others in few words, never the API’s own', () => {
    expect(said('Not an export of a known crypto platform')).toMatch(
      /pas reconnu/,
    )
    expect(said('Something new')).toBe('Ce fichier n’a pas pu être lu')
    expect(said('', 413)).toMatch(/5 Mo/)
    expect(said('', 500)).toBe('Ça n’a pas marché')
    expect(exportRefusal(null)).toBe('Pas de connexion')
  })
})

describe('« Capi a lu »', () => {
  it('says how many operations and their days in Paris', () => {
    expect(readSummary(read())).toBe(
      '12 opérations, du 10 janv. 2025 au 7 févr. 2025',
    )
    expect(
      readSummary(read({ counts: { new: 0, duplicates: 3, issues: 0 } })),
    ).toMatch(/^Rien de nouveau/)
    expect(periodText({ periodStart: null, periodEnd: null })).toBeNull()
  })

  it('warns of what is missing, unknown or not read', () => {
    expect(readWarnings(read())).toEqual([])
    const warnings = readWarnings(
      read({
        holdings: [coin('BTC', '-0.1', 'negative')],
        unknownOperations: [{ operation: 'margin', count: 2 }],
        issues: [{ lineNumber: 4 }, { lineNumber: 9 }],
      }),
    )
    expect(warnings).toHaveLength(3)
    expect(warnings[0]).toContain('BTC')
    expect(warnings[1]).toContain('margin')
    expect(warnings[2]).toContain('Lignes 4 et 9')
  })

  it('lists the coins left, and at most ten lines', () => {
    expect(
      readCoins([
        coin('BTC', '0.032'),
        coin('ETH', '0.000'),
        coin('XYZ', '5', 'unmapped'),
      ]).map(({ symbol }) => symbol),
    ).toEqual(['BTC'])
    expect(lineList(Array.from({ length: 12 }, (_, n) => n))).toMatch(
      /et 2 autres$/,
    )
  })
})
