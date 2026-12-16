import { describe, expect, it } from 'vitest'
import { expectedOccurrences } from '#/forecast/project.rules'
import { applyCredit, planPending, settlePastCharges } from './plan'

describe('planPending (#914)', () => {
  it('is pending until a charge is booked from the first one on', () => {
    expect(planPending(null, 'monthly', null)).toBe(false)
    expect(planPending('2026-12-14', 'monthly', null)).toBe(true)
    expect(planPending('2026-12-14', 'monthly', '2026-11-14')).toBe(true)
    // A bank books a day or two early: still the plan's first charge.
    expect(planPending('2026-12-14', 'monthly', '2026-12-12')).toBe(false)
    expect(planPending('2026-12-14', 'monthly', '2026-12-15')).toBe(false)
  })
})

describe('applyCredit (#914)', () => {
  it('lowers a charge by the credit left, never below zero', () => {
    expect(applyCredit(10_800, 4_642)).toEqual({
      chargedCents: 6_158,
      creditLeftCents: 0,
    })
    expect(applyCredit(1_000, 1_500)).toEqual({
      chargedCents: 0,
      creditLeftCents: 500,
    })
    expect(applyCredit(1_000, 0)).toEqual({
      chargedCents: 1_000,
      creditLeftCents: 0,
    })
  })
})

describe('expectedOccurrences with a credit (#914)', () => {
  const item = {
    id: 'r1',
    accountId: 'a1',
    name: 'Fictif',
    direction: 'debit' as const,
    cadence: 'weekly' as const,
    amountType: 'fixed' as const,
    isFixedCost: true,
    typicalAmountCents: 1_000,
    nextExpectedDate: '2026-12-01',
    endedOn: null,
    bookedDates: [],
    categoryName: null,
    categoryColor: null,
  }
  const window = {
    today: '2026-12-01',
    start: '2026-12-01',
    monthEnd: '2026-12-31',
  }

  it('lowers the first charges in order and skips one it covers whole', () => {
    const amounts = expectedOccurrences(
      { ...item, creditCents: 1_500 },
      window,
      null,
    ).map((o) => [o.expectedDate, o.amountCents])
    expect(amounts).toEqual([
      ['2026-12-08', -500],
      ['2026-12-15', -1_000],
      ['2026-12-22', -1_000],
      ['2026-12-29', -1_000],
    ])
  })

  it('leaves a credit (money in) as it is', () => {
    const credits = expectedOccurrences(
      { ...item, direction: 'credit', creditCents: 1_500 },
      window,
      null,
    )
    expect(credits[0].amountCents).toBe(1_000)
  })
})

describe('settlePastCharges (#914)', () => {
  it('takes off the credit used before the floor and keeps the next charge', () => {
    expect(
      settlePastCharges({
        startsOn: '2026-11-14',
        cadence: 'monthly',
        amountCents: 10_800,
        creditCents: 15_442,
        floor: '2026-12-03',
      }),
    ).toEqual({ startsOn: '2026-12-14', creditCents: 4_642 })
    expect(
      settlePastCharges({
        startsOn: '2026-12-14',
        cadence: 'monthly',
        amountCents: 10_800,
        creditCents: 4_642,
        floor: '2026-12-03',
      }),
    ).toEqual({ startsOn: '2026-12-14', creditCents: 4_642 })
  })
})
