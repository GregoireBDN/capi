import { describe, expect, it } from 'vitest'

import {
  closesOnRelease,
  currentOffset,
  dragOffset,
  slideOutMs,
} from './sheet-drag'

describe('dragOffset', () => {
  it('follows the finger 1:1 downwards', () => {
    expect(dragOffset(0)).toBe(0)
    expect(dragOffset(120)).toBe(120)
  })

  it('resists upwards, a few pixels at most', () => {
    expect(dragOffset(-10)).toBeLessThan(0)
    expect(dragOffset(-10)).toBeGreaterThan(-10)
    expect(dragOffset(-1000)).toBe(-24)
  })
})

describe('closesOnRelease', () => {
  it('springs back after a short drag', () => {
    expect(closesOnRelease({ offset: 40, height: 400, velocity: 0.1 })).toBe(
      false,
    )
  })

  it('closes past 30 % of the height', () => {
    expect(closesOnRelease({ offset: 130, height: 400, velocity: 0 })).toBe(
      true,
    )
  })

  it('closes a tall sheet past 140px', () => {
    expect(closesOnRelease({ offset: 150, height: 800, velocity: 0 })).toBe(
      true,
    )
  })

  it('closes on a downward flick, however short', () => {
    expect(closesOnRelease({ offset: 20, height: 400, velocity: 0.8 })).toBe(
      true,
    )
  })

  it('never closes when pulled up', () => {
    expect(closesOnRelease({ offset: -5, height: 400, velocity: 2 })).toBe(
      false,
    )
  })
})

describe('currentOffset', () => {
  it('reads the vertical translation of a matrix', () => {
    expect(currentOffset('none')).toBe(0)
    expect(currentOffset('')).toBe(0)
    expect(currentOffset('matrix(1, 0, 0, 1, 0, 42.5)')).toBe(42.5)
    expect(
      currentOffset(
        'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 60, 0, 1)',
      ),
    ).toBe(60)
  })
})

describe('slideOutMs', () => {
  it('is quicker after a fast flick, within bounds', () => {
    expect(slideOutMs(400, 3)).toBeLessThan(slideOutMs(400, 0.2))
    expect(slideOutMs(10, 5)).toBe(160)
    expect(slideOutMs(800, 0)).toBe(320)
  })
})
