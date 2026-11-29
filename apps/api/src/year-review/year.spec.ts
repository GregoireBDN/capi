import { describe, expect, it } from 'vitest'
import { defaultYear, sameDayYearBefore, yearPeriod } from './year'

describe('sameDayYearBefore', () => {
  it('keeps the day and month', () => {
    expect(sameDayYearBefore('2026-11-28')).toBe('2025-11-28')
  })

  it('turns 29 February into 28 February', () => {
    expect(sameDayYearBefore('2028-02-29')).toBe('2027-02-28')
  })
})

describe('defaultYear', () => {
  it('is the current year without data', () => {
    expect(defaultYear('2026-11-29', null)).toBe(2026)
  })

  it('is the year the data stops in when it stops before this year', () => {
    expect(defaultYear('2027-01-03', '2026-12-31')).toBe(2026)
  })

  it('is the current year once it has data', () => {
    expect(defaultYear('2027-01-03', '2027-01-02')).toBe(2027)
  })
})

describe('yearPeriod', () => {
  const today = '2026-11-29'

  it('is empty before any data of the year', () => {
    expect(yearPeriod(2026, '2025-12-31', today)).toMatchObject({
      status: 'empty',
      until: null,
      previousUntil: null,
    })
    expect(yearPeriod(2026, null, today).status).toBe('empty')
  })

  it('is partial inside the year, compared up to the same day', () => {
    expect(yearPeriod(2026, '2026-11-28', today)).toEqual({
      year: 2026,
      dataUntil: '2026-11-28',
      status: 'partial',
      until: '2026-11-28',
      previousYear: 2025,
      previousUntil: '2025-11-28',
      defaultYear: 2026,
    })
  })

  it('is complete once the data reaches 31 December', () => {
    expect(yearPeriod(2025, '2026-11-28', today)).toMatchObject({
      status: 'complete',
      until: '2025-12-31',
      previousUntil: '2024-12-31',
    })
  })
})
