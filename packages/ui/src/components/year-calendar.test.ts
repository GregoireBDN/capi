import { describe, expect, it } from 'vitest'
import { ringArcs, shortMonthName } from './year-calendar'

describe('ringArcs', () => {
  it('lays the parts one after the other on the scale of the total', () => {
    expect(
      ringArcs(
        [
          { value: 50, color: 'a' },
          { value: 25, color: 'b' },
        ],
        100,
      ),
    ).toEqual([
      { start: 0, share: 0.5, color: 'a' },
      { start: 0.5, share: 0.25, color: 'b' },
    ])
  })

  it('leaves out a part at zero or below and stops at a full turn', () => {
    const arcs = ringArcs(
      [
        { value: 0, color: 'a' },
        { value: -3, color: 'b' },
        { value: 80, color: 'c' },
        { value: 80, color: 'd' },
        { value: 80, color: 'e' },
      ],
      100,
    )
    expect(arcs.map((arc) => arc.color)).toEqual(['c', 'd'])
    expect(arcs[0].share + arcs[1].share).toBeCloseTo(1)
  })

  it('draws nothing over a total of zero', () => {
    expect(ringArcs([{ value: 0, color: 'a' }], 0)).toEqual([])
  })
})

describe('shortMonthName', () => {
  it('names every month the same way, without a dot', () => {
    expect(['2026-01', '2026-08', '2027-12'].map(shortMonthName)).toEqual([
      'Janv',
      'Août',
      'Déc',
    ])
  })
})
