import { describe, expect, it } from 'vitest'
import { barOpacity, barScale, columnAt, namedEvery } from './bars'

describe('columnAt', () => {
  it('finds the column', () => {
    expect(columnAt(0, 4, 100)).toBe(0)
    expect(columnAt(26, 4, 100)).toBe(1)
    expect(columnAt(100, 4, 100)).toBe(3)
  })
})

describe('barScale', () => {
  it('puts negatives under the zero line', () => {
    const { zero, bar } = barScale([100, -100], 80)
    expect(zero).toBe(40)
    expect(bar(100)).toEqual({ top: 0, height: 40 })
    expect(bar(-100)).toEqual({ top: 40, height: 40 })
  })

  it('draws nothing for zeros', () => {
    expect(barScale([0, 0], 80).bar(0).height).toBe(0)
  })
})

describe('namedEvery', () => {
  it('names fewer months as they get narrow', () => {
    expect(namedEvery(6, 300)).toBe(1)
    expect(namedEvery(12, 300)).toBe(2)
    expect(namedEvery(24, 300)).toBe(3)
    expect(namedEvery(12, 0)).toBe(1)
  })
})

describe('barOpacity', () => {
  it('keeps the month under way paler than a finished one', () => {
    expect(barOpacity(5, null, true)).toBeLessThan(barOpacity(4, null))
    expect(barOpacity(5, 2, true)).toBeLessThan(barOpacity(4, 2))
  })

  it('tells the touched bar from the others, under way or not', () => {
    expect(barOpacity(2, 2)).toBe(1)
    expect(barOpacity(5, 5, true)).toBeGreaterThan(barOpacity(4, 5))
  })
})
