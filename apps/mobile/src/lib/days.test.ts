import { describe, expect, it } from 'vitest'
import { fromLocalDate, longDay, toLocalDate } from './days'

describe('calendar days', () => {
  it('names a day', () => {
    expect(longDay('2026-12-23')).toBe('Mercredi 23 déc.')
  })

  it('goes through the native picker unchanged', () => {
    expect(fromLocalDate(toLocalDate('2026-10-25'))).toBe('2026-10-25')
  })
})
