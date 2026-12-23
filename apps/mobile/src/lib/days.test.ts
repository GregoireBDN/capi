import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  fromLocalDate,
  longDay,
  monthEnd,
  toLocalDate,
  today,
} from './days'

afterEach(() => vi.useRealTimers())

describe('calendar days', () => {
  it('moves over months, years and the clock change', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
  })

  it('names a day', () => {
    expect(longDay('2026-12-23')).toBe('Mercredi 23 déc.')
    expect(monthEnd('2026-10')).toBe('Fin oct. 2026')
  })

  it('goes through the native picker unchanged', () => {
    expect(fromLocalDate(toLocalDate('2026-10-25'))).toBe('2026-10-25')
  })

  it('takes today in Paris, not on the phone', () => {
    vi.useFakeTimers({ now: new Date('2026-06-30T22:30:00Z') })
    expect(today()).toBe('2026-07-01')
  })
})
