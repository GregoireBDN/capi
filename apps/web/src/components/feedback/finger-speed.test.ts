import { describe, expect, it } from 'vitest'
import { fingerSpeed } from './finger-speed'

describe('fingerSpeed', () => {
  const thrown = [
    { at: 0, moment: 0 },
    { at: 20, moment: 100 },
    { at: 60, moment: 150 },
  ]
  it('reads the last moments, not the whole way', () => {
    expect(fingerSpeed(thrown, 160)).toBe(800)
  })
  it('is none for a finger that stood still, or has not moved', () => {
    expect(fingerSpeed(thrown, 300)).toBe(0)
    expect(fingerSpeed(thrown.slice(0, 1), 5)).toBe(0)
    expect(fingerSpeed([], 5)).toBe(0)
  })
})
