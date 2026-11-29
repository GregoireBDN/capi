import { describe, expect, it } from 'vitest'
import {
  budgetPace,
  daysBetween,
  daysInMonth,
  isStale,
  STALE_AFTER_DAYS,
} from './glance'

describe('daysBetween / isStale', () => {
  it('counts calendar days, across months and years', () => {
    expect(daysBetween('2026-11-11', '2026-11-21')).toBe(10)
    expect(daysBetween('2026-10-31', '2026-11-01')).toBe(1)
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1)
    expect(daysBetween('2026-11-21', '2026-11-21')).toBe(0)
  })

  it('calls data stale past seven days, not on the seventh', () => {
    expect(STALE_AFTER_DAYS).toBe(7)
    expect(isStale('2026-11-14', '2026-11-21')).toBe(false)
    expect(isStale('2026-11-13', '2026-11-21')).toBe(true)
    expect(isStale(null, '2026-11-21')).toBe(false)
  })
})

describe('budgetPace', () => {
  it('reads the month against an even pace at the day given', () => {
    // 2 225 € over 30 days, day 21: the pace is 1 557,50 €.
    expect(
      budgetPace({
        targetCents: 222_500,
        spentCents: 118_000,
        day: 21,
        daysInMonth: 30,
      }),
    ).toEqual({
      leftCents: 104_500,
      paceCents: 155_750,
      aheadCents: -37_750,
      over: false,
      state: 'under',
    })
  })

  it('is on pace within 10 €, ahead above it, over past the target', () => {
    const at = (spentCents: number, day = 15) =>
      budgetPace({ targetCents: 60_000, spentCents, day, daysInMonth: 30 })
        .state
    expect(at(30_500)).toBe('on')
    expect(at(29_200)).toBe('on')
    expect(at(28_900)).toBe('under')
    expect(at(31_100)).toBe('ahead')
    expect(at(60_100, 28)).toBe('over')
  })

  it('has no pace before the first day of data', () => {
    expect(
      budgetPace({
        targetCents: 60_000,
        spentCents: 0,
        day: 0,
        daysInMonth: 31,
      }).paceCents,
    ).toBe(0)
  })
})

describe('daysInMonth', () => {
  it('knows the length of each month, leap years included', () => {
    expect(daysInMonth('2026-11')).toBe(30)
    expect(daysInMonth('2026-12')).toBe(31)
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
  })
})
