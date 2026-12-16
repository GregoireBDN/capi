import { describe, expect, it } from 'vitest'

import { meterPercent, meterTone } from './meter'

describe('meterPercent', () => {
  it('is the share of max, between 0 and 100', () => {
    expect(meterPercent(25, 100)).toBe(25)
    expect(meterPercent(150, 100)).toBe(100)
    expect(meterPercent(-5, 100)).toBe(0)
    expect(meterPercent(5, 0)).toBe(0)
    expect(meterPercent(Number.NaN, 10)).toBe(0)
  })
})

describe('meterTone', () => {
  it('stays in its colour until over, never amber at 80 %', () => {
    expect(meterTone(8000, 10000)).toBe('primary')
    expect(meterTone(9900, 10000)).toBe('primary')
    expect(meterTone(10000, 10000)).toBe('primary')
    expect(meterTone(10001, 10000)).toBe('over')
  })
})
