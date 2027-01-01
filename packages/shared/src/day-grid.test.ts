import { describe, expect, it } from 'vitest'
import { canPickDay, monthRange, monthWithin, openingMonth } from './day-grid'

const today = '2026-12-16'

describe('the calendar of days (#1655)', () => {
  it('turns to the months of its bounds, else far both ways', () => {
    expect(monthRange(today, { min: '2026-11-03', max: today })).toEqual({
      first: '2026-11',
      last: '2026-12',
    })
    expect(monthRange(today, {})).toEqual({ first: '1976-12', last: '2056-12' })
  })

  it('brings a month back among them', () => {
    const range = { first: '2024-03', last: '2026-12' }
    expect(monthWithin('2024-01', range)).toBe('2024-03')
    expect(monthWithin('2027-02', range)).toBe('2026-12')
    expect(monthWithin('2025-07', range)).toBe('2025-07')
  })

  it('opens on the chosen day, else on today, within the bounds', () => {
    expect(openingMonth('2019-03-15', today, { max: today })).toBe('2019-03')
    expect(openingMonth('', today, {})).toBe('2026-12')
    expect(openingMonth('', today, { max: '2026-10-31' })).toBe('2026-10')
  })

  it('offers both bounds and nothing past them', () => {
    const bounds = { min: '2026-12-03', max: today }
    expect(canPickDay('2026-12-02', bounds)).toBe(false)
    expect(canPickDay('2026-12-03', bounds)).toBe(true)
    expect(canPickDay(today, bounds)).toBe(true)
    expect(canPickDay('2026-12-17', bounds)).toBe(false)
    expect(canPickDay('1990-01-01', {})).toBe(true)
  })
})
