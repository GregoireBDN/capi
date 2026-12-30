import { describe, expect, it } from 'vitest'
import { curvePoints, nearestPoint, ringArcs, shareOf } from './chart'

describe('shareOf', () => {
  it('stays between nothing and all', () => {
    expect(shareOf(50, 200)).toBe(0.25)
    expect(shareOf(300, 200)).toBe(1)
    expect(shareOf(-10, 200)).toBe(0)
    expect(shareOf(10, 0)).toBe(0)
  })
})

describe('curvePoints', () => {
  const box = { width: 116, height: 60, pad: 8 }

  it('spreads the values from edge to edge', () => {
    expect(curvePoints([0, 50, 100], box)).toEqual([
      { x: 8, y: 52 },
      { x: 58, y: 30 },
      { x: 108, y: 8 },
    ])
  })

  it('draws equal values as a flat line, and one value without a NaN', () => {
    expect(curvePoints([5, 5], box).map(({ y }) => y)).toEqual([30, 30])
    expect(curvePoints([5], box)).toEqual([{ x: 8, y: 30 }])
  })

  it('puts two curves on one scale', () => {
    const among = [0, 100, 50, 50]
    expect(curvePoints([50, 50], box, among).map(({ y }) => y)).toEqual([
      30, 30,
    ])
    expect(curvePoints([0, 100], box, among).map(({ y }) => y)).toEqual([52, 8])
  })
})

describe('under the finger', () => {
  it('finds the nearest point, also past the edges', () => {
    expect(nearestPoint(-20, 5, { width: 100, pad: 0 })).toBe(0)
    expect(nearestPoint(60, 5, { width: 100, pad: 0 })).toBe(2)
    expect(nearestPoint(500, 5, { width: 100, pad: 0 })).toBe(4)
  })
})

describe('ringArcs', () => {
  it('follows one another and stops at a full turn', () => {
    const arcs = ringArcs(
      [
        { value: 60, color: 'a' },
        { value: 0, color: 'b' },
        { value: 80, color: 'c' },
      ],
      100,
    )
    expect(arcs).toEqual([
      { start: 0, share: 0.6, color: 'a' },
      { start: 0.6, share: 0.4, color: 'c' },
    ])
  })
})
