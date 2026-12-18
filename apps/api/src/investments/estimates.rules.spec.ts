import { describe, expect, it } from 'vitest'
import {
  divideHalfEven,
  estimateMonthEnds,
  MAX_ESTIMATED_MONTHS,
  monthEndsAfter,
  yearlyRate,
} from './estimates.rules'

const value = (
  date: string,
  valueCents: number,
  contributionsCents: number | null = null,
) => ({ date, valueCents, contributionsCents })

describe('estimated month ends (#939)', () => {
  it('lists the month ends after the latest value and before today', () => {
    expect(monthEndsAfter('2026-09-30', '2026-12-18')).toEqual([
      '2026-10-31',
      '2026-11-30',
    ])
    expect(monthEndsAfter('2026-10-12', '2026-12-01')).toEqual([
      '2026-10-31',
      '2026-11-30',
    ])
    // A month end is past from the next day only.
    expect(monthEndsAfter('2026-10-12', '2026-10-31')).toEqual([])
    expect(monthEndsAfter('2026-11-30', '2026-12-18')).toEqual([])
  })

  it('stops after a year: the month close asks again', () => {
    const ends = monthEndsAfter('2024-01-31', '2026-12-18')
    expect(ends).toHaveLength(MAX_ESTIMATED_MONTHS)
    expect(ends.at(-1)).toBe('2025-01-31')
  })

  it('grows a life insurance at its own pace, money paid in left out', () => {
    // +1 000 € over a year on 50 000 €, of which 500 € paid in: 1 %.
    const rate = yearlyRate(
      value('2025-09-30', 50_000_00),
      value('2026-09-30', 51_000_00),
      [{ date: '2026-03-02', amountCents: 500_00 }],
    )
    expect(Number(rate.num) / Number(rate.den)).toBeCloseTo(0.01)
    const [october] = estimateMonthEnds({
      type: 'life_insurance',
      values: [value('2026-09-30', 51_000_00), value('2025-09-30', 50_000_00)],
      flows: [{ date: '2026-03-02', amountCents: 500_00 }],
      today: '2026-11-05',
    })
    // 51 000 € × 1 % × 31 / 365 = 43,32 €.
    expect(october).toEqual({ date: '2026-10-31', valueCents: 51_043_32 })
  })

  it('prefers the invested amounts typed on both values', () => {
    const rate = yearlyRate(
      value('2025-09-30', 10_000_00, 9_000_00),
      value('2026-09-30', 12_000_00, 11_000_00),
      [],
    )
    // +2 000 €, of which 2 000 € paid in: no growth.
    expect(rate.num).toBe(0n)
  })

  it('caps the pace and needs two values a month apart', () => {
    const fast = yearlyRate(
      value('2026-08-31', 10_000_00),
      value('2026-09-30', 12_000_00),
      [],
    )
    expect(fast).toEqual({ num: 10n, den: 100n })
    const crash = yearlyRate(
      value('2026-08-31', 10_000_00),
      value('2026-09-30', 5_000_00),
      [],
    )
    expect(crash).toEqual({ num: -10n, den: 100n })
    expect(
      yearlyRate(
        value('2026-09-20', 10_000_00),
        value('2026-09-30', 12_000_00),
        [],
      ).num,
    ).toBe(0n)
    expect(yearlyRate(undefined, value('2026-09-30', 1_00), []).num).toBe(0n)
  })

  it('keeps a PEA’s last value, adding the money paid in after it', () => {
    expect(
      estimateMonthEnds({
        type: 'brokerage',
        values: [value('2026-08-31', 9_000_00), value('2026-09-30', 10_000_00)],
        flows: [{ date: '2026-11-03', amountCents: 200_00 }],
        today: '2026-12-18',
      }),
    ).toEqual([
      { date: '2026-10-31', valueCents: 10_000_00 },
      { date: '2026-11-30', valueCents: 10_200_00 },
    ])
  })

  it('estimates nothing without a real value, and never below zero', () => {
    expect(
      estimateMonthEnds({
        type: 'employee_savings',
        values: [],
        flows: [],
        today: '2026-12-18',
      }),
    ).toEqual([])
    expect(
      estimateMonthEnds({
        type: 'employee_savings',
        values: [value('2026-10-31', 100_00)],
        flows: [{ date: '2026-11-10', amountCents: -500_00 }],
        today: '2026-12-18',
      }),
    ).toEqual([{ date: '2026-11-30', valueCents: 0 }])
  })

  it('rounds half to even', () => {
    expect(divideHalfEven(5n, 2n)).toBe(2n)
    expect(divideHalfEven(7n, 2n)).toBe(4n)
    expect(divideHalfEven(-5n, 2n)).toBe(-2n)
    expect(divideHalfEven(10n, 3n)).toBe(3n)
  })
})
