import { describe, expect, it } from 'vitest'
import { nextMonthDay } from './monthly-charges'

describe('nextMonthDay (#1036)', () => {
  it('keeps the day, the last one at month end', () => {
    expect(nextMonthDay('2026-12-05')).toBe('2027-01-05')
    expect(nextMonthDay('2026-01-31')).toBe('2026-02-28')
    expect(nextMonthDay('2026-02-28')).toBe('2026-03-31')
    expect(nextMonthDay('2026-04-30')).toBe('2026-05-31')
    expect(nextMonthDay('2026-01-30')).toBe('2026-02-28')
  })
})
