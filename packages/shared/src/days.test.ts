import { describe, expect, it } from 'vitest'
import {
  addDays,
  addMonths,
  daysBetween,
  isOutOfDate,
  parseFrenchDate,
  previousDay,
} from './days'

describe('calendar days', () => {
  it('moves over months, years and the clock change', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(previousDay('2026-01-01')).toBe('2025-12-31')
  })

  it('keeps the day within a shorter month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2026-01-31', -2)).toBe('2025-11-30')
    expect(addMonths('2026-02-28', 12)).toBe('2027-02-28')
  })

  it('counts whole days across the clock change', () => {
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetween('2026-10-26', '2026-10-24')).toBe(-2)
  })

  it('reads a French date only when it exists', () => {
    expect(parseFrenchDate('1/7/2024')).toBe('2024-07-01')
    expect(parseFrenchDate('29/02/2026')).toBeNull()
  })

  it('flags data that stops before the end of the previous month', () => {
    expect(isOutOfDate('2026-10-31', '2026-11-19')).toBe(false)
    expect(isOutOfDate('2026-10-30', '2026-11-19')).toBe(true)
    expect(isOutOfDate(null, '2026-11-19')).toBe(true)
  })
})
