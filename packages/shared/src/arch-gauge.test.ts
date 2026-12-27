import { describe, expect, it } from 'vitest'
import { archArcs, archPoint, archShade } from './arch-gauge'

const shape = { half: 50, gap: 1, min: 1.5 }

describe('archArcs', () => {
  it('gives each part an arc as long as its share, a gap between', () => {
    expect(archArcs([300, 100], shape)).toEqual([
      { index: 0, start: 0, length: 36.5, middle: 18.25 },
      { index: 1, start: 37.5, length: 12.5, middle: 43.75 },
    ])
  })

  it('keeps a tiny part visible', () => {
    const arcs = archArcs([10_000, 1], shape)
    expect(arcs[1].length).toBe(1.5)
  })

  it('draws nothing for a value at or under zero', () => {
    expect(archArcs([200, -50, 0], shape)).toEqual([
      { index: 0, start: 0, length: 50, middle: 25 },
    ])
    expect(archArcs([0, -1], shape)).toEqual([])
  })
})

describe('archPoint', () => {
  it('goes from the left end over the top to the right end', () => {
    expect(archPoint(0, 50).x).toBeCloseTo(-1)
    expect(archPoint(25, 50).y).toBeCloseTo(-1)
    expect(archPoint(50, 50).x).toBeCloseTo(1)
  })
})

describe('archShade', () => {
  it('goes from the colour itself to its palest shade', () => {
    expect(archShade(0, 3)).toBe(1)
    expect(archShade(2, 3)).toBeCloseTo(0.42)
    expect(archShade(0, 1)).toBe(1)
  })
})
