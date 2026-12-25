import { describe, expect, it } from 'vitest'
import { keptSince, keptTime } from './offline-figures'

const now = new Date('2026-12-23T09:00:00Z')
const read = (instant: string) => keptTime(Date.parse(instant), now)

describe('keptTime', () => {
  it('is the hour in Paris today', () => {
    expect(read('2026-12-23T07:31:00Z')).toBe('8:31')
    // 00:10 in Paris, still the 22nd in UTC.
    expect(read('2026-12-22T23:10:00Z')).toBe('0:10')
  })

  it('is the day before today', () => {
    expect(read('2026-12-22T19:00:00Z')).toBe('22 déc.')
  })

  it('follows the name of a figure', () => {
    const since = (instant: string) => keptSince(Date.parse(instant), now)
    expect(since('2026-12-23T07:31:00Z')).toBe('à 8:31')
    expect(since('2026-12-22T19:00:00Z')).toBe('au 22 déc.')
  })
})
