import { describe, expect, it } from 'vitest'
import { longDay } from './days'

describe('calendar days', () => {
  it('names a day', () => {
    expect(longDay('2026-12-23')).toBe('Mercredi 23 déc.')
  })
})
