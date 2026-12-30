import { describe, expect, it } from 'vitest'
import {
  archArcs,
  archFigureSize,
  archFigureWidth,
  archPoint,
  archShade,
} from './arch-gauge'

const shape = { half: 50, gap: 1, min: 1.5 }

describe('archArcs', () => {
  it('gives each part an arc as long as its share, a gap between', () => {
    expect(archArcs([300, 100], shape)).toEqual([
      { index: 0, start: 0, length: 36.75, middle: 18.375 },
      { index: 1, start: 37.75, length: 12.25, middle: 43.875 },
    ])
  })

  it('keeps a tiny part visible and still ends where the arch ends', () => {
    const arcs = archArcs([10_000, 3_000, 1, 1], shape)
    expect(arcs[2].length).toBe(1.5)
    expect(arcs[3].length).toBe(1.5)
    const last = arcs[3]
    expect(last.start + last.length).toBeCloseTo(50)
    // The longer arcs give the room, in proportion.
    expect(arcs[0].length / arcs[1].length).toBeCloseTo(10 / 3)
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

describe('archFigureSize', () => {
  it('writes a short figure at its full size', () => {
    expect(archFigureSize('725 €', 352)).toBeCloseTo(57.75)
    // A narrower arch: the same share of its width.
    expect(archFigureSize('725 €', 256)).toBeCloseTo(42)
  })

  it('writes a long figure smaller, between the feet of the arch', () => {
    const size = archFigureSize('1 000 000 €', 352)
    expect(size).toBeLessThan(57.75)
    expect(size * archFigureWidth('1 000 000 €')).toBeCloseTo(352 * 0.54)
  })
})
