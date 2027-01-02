import { describe, expect, it } from 'vitest'
import { addDays } from '#/common/calendar'
import { halfMonths, rateOn, yearInterest } from './interest'

/** End-of-day balances over 2027 and its eve, from the days they change. */
function days(changes: Record<string, number>, from = '2026-12-31') {
  const points: { date: string; balanceCents: number }[] = []
  let current: number | null = null
  for (let day = from; day <= '2027-12-31'; day = addDays(day, 1)) {
    current = changes[day] ?? current
    if (current !== null) points.push({ date: day, balanceCents: current })
  }
  return points
}

const RATE = [{ effectiveFrom: '2027-01-01', bps: 240 }]
/** 1 000 € at 2,4 %: 24 € a year, 1 € a half-month. */
const steady = days({ '2026-12-31': 100_000 })

describe('halfMonths', () => {
  it('cuts a year in 24, each month at its 15th', () => {
    const halves = halfMonths(2028)
    expect(halves).toHaveLength(24)
    expect(halves[3]).toEqual({ start: '2028-02-16', end: '2028-02-29' })
    expect(halves[23]).toEqual({ start: '2028-12-16', end: '2028-12-31' })
  })
})

describe('rateOn', () => {
  it('is the latest rate that applies, in any order', () => {
    const rates = [
      { effectiveFrom: '2027-02-01', bps: 260 },
      { effectiveFrom: '2027-01-01', bps: 170 },
    ]
    expect(rateOn(rates, '2026-12-31')).toBeNull()
    expect(rateOn(rates, '2027-01-31')).toBe(170)
    expect(rateOn(rates, '2027-02-01')).toBe(260)
  })
})

describe('yearInterest', () => {
  it('pays the yearly rate on a balance that stays', () => {
    expect(yearInterest(2027, steady, RATE, '2027-01-01')).toEqual({
      earnedCents: 0,
      upcomingCents: 2_400,
      totalCents: 2_400,
    })
  })

  it('has earned only the half-months that are over', () => {
    const at = (today: string) =>
      yearInterest(2027, steady, RATE, today).earnedCents
    expect(at('2027-01-15')).toBe(0)
    expect(at('2027-01-16')).toBe(100)
    expect(at('2027-06-15')).toBe(1_000)
    expect(at('2027-06-16')).toBe(1_100)
  })

  it('counts money put in from the next half-month', () => {
    for (const day of ['2027-06-01', '2027-06-10', '2027-06-15']) {
      const points = days({ '2026-12-31': 100_000, [day]: 200_000 })
      // 13 half-months at 2 000 € from 16 June, 11 at 1 000 €.
      expect(yearInterest(2027, points, RATE, '2027-01-01').totalCents).toBe(
        3_700,
      )
    }
  })

  it('stops counting money taken out from its half-month on', () => {
    for (const day of ['2027-06-16', '2027-06-30']) {
      const points = days({ '2026-12-31': 200_000, [day]: 100_000 })
      // 11 half-months at 2 000 €, 13 at 1 000 €.
      expect(yearInterest(2027, points, RATE, '2027-01-01').totalCents).toBe(
        3_500,
      )
    }
  })

  it('does not pay on money in and out within a half-month', () => {
    const points = days({
      '2026-12-31': 100_000,
      '2027-03-02': 900_000,
      '2027-03-10': 100_000,
    })
    expect(yearInterest(2027, points, RATE, '2027-01-01').totalCents).toBe(
      2_400,
    )
  })

  it('applies each rate from its day on', () => {
    const rates = [...RATE, { effectiveFrom: '2027-07-01', bps: 480 }]
    expect(yearInterest(2027, steady, rates, '2027-01-01').totalCents).toBe(
      3_600,
    )
  })

  it('pays nothing without a rate, a balance or money', () => {
    const none = { earnedCents: 0, upcomingCents: 0, totalCents: 0 }
    expect(yearInterest(2027, steady, [], '2027-06-15')).toEqual(none)
    expect(yearInterest(2027, [], RATE, '2027-06-15')).toEqual(none)
    const overdrawn = days({ '2026-12-31': -50_000 })
    expect(yearInterest(2027, overdrawn, RATE, '2027-06-15')).toEqual(none)
  })

  it('starts with the first half-month after the first balance known', () => {
    const points = days({ '2027-12-10': 100_000 }, '2027-12-10')
    expect(yearInterest(2027, points, RATE, '2027-12-10').totalCents).toBe(100)
  })

  it('rounds once, half to even, and the parts always add up', () => {
    const points = days({ '2026-12-31': 12_345 })
    const result = yearInterest(
      2027,
      points,
      [{ effectiveFrom: '2027-01-01', bps: 170 }],
      '2027-06-16',
    )
    // 123,45 € × 1,7 % = 2,098… €
    expect(result.totalCents).toBe(210)
    expect(result.earnedCents + result.upcomingCents).toBe(210)
  })
})
