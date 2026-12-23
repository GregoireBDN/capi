import { describe, expect, it } from 'vitest'
import { monthShort, monthsOf } from './months'

describe('names', () => {
  it('says a month short', () => {
    expect(monthShort('2026-02')).toBe('Févr')
  })

  it('lists the twelve months of a year', () => {
    const months = monthsOf(2026)
    expect(months).toHaveLength(12)
    expect(months[0]).toBe('2026-01')
    expect(months[11]).toBe('2026-12')
  })
})
