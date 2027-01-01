import { describe, expect, it } from 'vitest'
import {
  type FixedChargeSeries,
  fixedChargesByCategory,
  preparedTargetCents,
} from './fixed-charges'

/** Synthetic series only. */
function series(overrides: Partial<FixedChargeSeries> = {}): FixedChargeSeries {
  return {
    id: 'music',
    accountId: 'checking',
    name: 'Test music',
    direction: 'debit',
    status: 'confirmed',
    active: true,
    cadence: 'monthly',
    amountType: 'fixed',
    isFixedCost: true,
    typicalAmountCents: 1_200,
    ownMonthlyEquivalentCents: 1_200,
    nextExpectedDate: '2026-12-20',
    endedOn: null,
    termMonths: null,
    creditCents: null,
    categoryId: 'subscriptions',
    categoryName: 'Test subscriptions',
    categoryColor: null,
    occurrences: [{ date: '2026-11-20', amountCents: 1_200 }],
    share: null,
    categoryParts: [],
    ...overrides,
  }
}

const HORIZONS = new Map([['checking', '2026-12-08']])

describe('fixedChargesByCategory', () => {
  it('lists the charges booked in the month, then those to come', () => {
    const lines = fixedChargesByCategory(
      [
        series(),
        series({
          id: 'video',
          name: 'Test video',
          typicalAmountCents: 1_400,
          ownMonthlyEquivalentCents: 1_400,
          nextExpectedDate: '2027-01-03',
          occurrences: [
            { date: '2026-12-03', amountCents: 1_400 },
            { date: '2026-11-03', amountCents: 1_400 },
          ],
        }),
      ],
      '2026-12',
      HORIZONS,
    )
    expect(lines).toEqual([
      {
        categoryId: 'subscriptions',
        charges: [
          {
            recurringItemId: 'video',
            name: 'Test video',
            amountCents: 1_400,
            charged: true,
            on: '2026-12-03',
          },
          {
            recurringItemId: 'music',
            name: 'Test music',
            amountCents: 1_200,
            charged: false,
            on: '2026-12-20',
          },
        ],
        fixedCents: 2_600,
        toComeCents: 1_200,
        averagedCents: 2_600,
      },
    ])
  })

  it('leaves out credits, suggestions, items without category and ended ones', () => {
    const lines = fixedChargesByCategory(
      [
        series({ id: 'salary', direction: 'credit' }),
        series({ id: 'maybe', status: 'suggested' }),
        series({ id: 'none', categoryId: null }),
        series({ id: 'ended', endedOn: '2026-12-15' }),
      ],
      '2026-12',
      HORIZONS,
    )
    expect(lines).toEqual([])
  })

  it('keeps a charge booked before the item went inactive', () => {
    const [line] = fixedChargesByCategory(
      [
        series({
          active: false,
          occurrences: [{ date: '2026-12-02', amountCents: 1_200 }],
        }),
      ],
      '2026-12',
      HORIZONS,
    )
    expect(line.charges.map((c) => [c.on, c.charged])).toEqual([
      ['2026-12-02', true],
    ])
  })

  it('lowers a charge to come by the credit left, and skips one it covers', () => {
    const lines = fixedChargesByCategory(
      [series({ creditCents: 1_200 })],
      '2026-12',
      HORIZONS,
    )
    expect(lines).toEqual([])
    const [line] = fixedChargesByCategory(
      [series({ creditCents: 200 })],
      '2026-12',
      HORIZONS,
    )
    expect(line.toComeCents).toBe(1_000)
  })

  it('counts a prepaid renewal in its month but not in the averaged part', () => {
    const [line] = fixedChargesByCategory(
      [
        series({
          id: 'yearly',
          termMonths: 12,
          typicalAmountCents: 6_000,
          ownMonthlyEquivalentCents: 500,
          nextExpectedDate: '2026-12-28',
          occurrences: [{ date: '2025-12-28', amountCents: 6_000 }],
        }),
      ],
      '2026-12',
      HORIZONS,
    )
    expect(line).toMatchObject({
      fixedCents: 6_000,
      toComeCents: 6_000,
      averagedCents: 0,
    })
  })

  it('expects every charge of a future month', () => {
    const [line] = fixedChargesByCategory(
      [series({ cadence: 'weekly', nextExpectedDate: '2026-12-11' })],
      '2027-01',
      HORIZONS,
    )
    expect(line.charges.map((c) => c.on)).toEqual([
      '2027-01-01',
      '2027-01-08',
      '2027-01-15',
      '2027-01-22',
      '2027-01-29',
    ])
    expect(line.charges.every((c) => !c.charged)).toBe(true)
  })

  it('counts the owner’s part of a shared charge, from the share’s start', () => {
    const [line] = fixedChargesByCategory(
      [
        series({
          id: 'rent',
          typicalAmountCents: 90_000,
          ownMonthlyEquivalentCents: 45_000,
          nextExpectedDate: '2026-12-28',
          occurrences: [
            { date: '2026-12-01', amountCents: 90_000 },
            { date: '2026-11-01', amountCents: 90_000 },
          ],
          share: { bps: 5_000, amountCents: null, from: '2026-12-15' },
        }),
      ],
      '2026-12',
      HORIZONS,
    )
    expect(line.charges.map((c) => [c.on, c.amountCents])).toEqual([
      ['2026-12-01', 90_000],
      ['2026-12-28', 45_000],
    ])
    expect(line.averagedCents).toBe(45_000)
  })

  it('sorts the categories by their fixed amount, biggest first', () => {
    const lines = fixedChargesByCategory(
      [
        series(),
        series({
          id: 'rent',
          categoryId: 'housing',
          typicalAmountCents: 70_000,
        }),
      ],
      '2026-12',
      HORIZONS,
    )
    expect(lines.map((l) => l.categoryId)).toEqual(['housing', 'subscriptions'])
  })
})

describe('preparedTargetCents', () => {
  it('is the average alone without fixed charges', () => {
    expect(preparedTargetCents(34_040, null)).toEqual({
      restCents: 34_040,
      suggestedCents: 34_000,
    })
  })

  it('adds the month’s fixed charges to the average of the rest', () => {
    // Past average 80 €, of which 43 € was the monthly pass: 37 € of rest.
    expect(
      preparedTargetCents(8_000, { fixedCents: 4_300, averagedCents: 4_300 }),
    ).toEqual({ restCents: 3_700, suggestedCents: 8_000 })
  })

  it('never lets the rest go below zero', () => {
    // A subscription new this month: higher than the past average.
    expect(
      preparedTargetCents(1_000, { fixedCents: 2_600, averagedCents: 2_600 }),
    ).toEqual({ restCents: 0, suggestedCents: 2_600 })
  })

  it('counts a yearly renewal whole in its month', () => {
    expect(
      preparedTargetCents(2_000, { fixedCents: 6_000, averagedCents: 0 }),
    ).toEqual({ restCents: 2_000, suggestedCents: 8_000 })
  })
})
