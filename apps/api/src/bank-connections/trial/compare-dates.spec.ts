import { describe, expect, it } from 'vitest'
import type { ParsedRow } from '#/imports'
import type { BankOperation } from '../bank-connector'
import { compareSources, formatDifferences } from './compare-dates'

const operation = (changes: Partial<BankOperation>): BankOperation => ({
  bookingDate: '2026-12-03',
  valueDate: '2026-12-01',
  transactionDate: null,
  amountCents: -1250,
  balanceAfterCents: null,
  label: 'BOULANGERIE FICTIVE',
  ...changes,
})
const row = (changes: Partial<ParsedRow>): ParsedRow => ({
  lineNumber: 1,
  bookingDate: '2026-12-01',
  valueDate: '2026-12-01',
  amountCents: -1250,
  balanceAfterCents: null,
  rawLabel: 'BOULANGERIE FICTIVE',
  ...changes,
})

describe('compareSources', () => {
  it('tells which of the provider’s dates is the export’s', () => {
    const { dates, bookingGaps } = compareSources(
      [operation({}), operation({ amountCents: -900 })],
      [row({}), row({ amountCents: -900 })],
    )
    expect([...bookingGaps]).toEqual([[2, 2]])
    expect(dates).toMatchObject([
      { date: 'bookingDate', given: 2, isExportDate: 0 },
      {
        date: 'valueDate',
        given: 2,
        isExportDate: 2,
        isExportValueDate: 2,
        comparison: { exact: 2, nearDay: 0 },
      },
      { date: 'transactionDate', given: 0, isExportDate: 0 },
    ])
  })

  it('pairs only amounts each source has once', () => {
    const twice = [operation({}), operation({})]
    expect(compareSources(twice, [row({})]).surePairs).toBe(0)
  })

  it.each([
    ['Boulangerie  fictive', 'same'],
    ['BOULANGERIEFICTIVE', 'spacing'],
    ['PAIEMENT CB BOULANGERIE FICTIVE', 'contained'],
    ['BOULANGERIE LYON FICTIVE', 'close'],
    ['GARAGE', 'other'],
  ])('compares the label « %s »: %s', (label, expected) => {
    const { labels } = compareSources([operation({ label })], [row({})])
    expect(labels).toMatchObject({ [expected]: 1 })
  })

  it('prints counts, never a label, an amount or a day', () => {
    const text = formatDifferences(compareSources([operation({})], [row({})]))
    expect(text).toContain('2d: 1')
    expect(text).not.toMatch(/BOULANGERIE|1250|12[.,]50|2026-/)
  })
})
