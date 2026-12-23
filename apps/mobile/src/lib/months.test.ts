import { describe, expect, it } from 'vitest'
import { monthName, monthShort, monthsOf, shiftMonth } from './months'

describe('shiftMonth', () => {
  it('goes through the years both ways', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-05', -17)).toBe('2024-12')
    expect(shiftMonth('2026-05', 0)).toBe('2026-05')
  })
})

describe('names', () => {
  it('says a month long and short', () => {
    expect(monthName('2026-08')).toBe('Août 2026')
    expect(monthShort('2026-02')).toBe('Févr')
  })

  it('lists the twelve months of a year', () => {
    const months = monthsOf(2026)
    expect(months).toHaveLength(12)
    expect(months[0]).toBe('2026-01')
    expect(months[11]).toBe('2026-12')
  })
})
