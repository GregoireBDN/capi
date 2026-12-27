import { afterEach, describe, expect, it } from 'vitest'

import { setDiscreet } from '../../lib/discreet'
import { formatCompactEuros } from './format'
import {
  chartMargin,
  curveValueAxis,
  latestValue,
  latestValueElements,
} from './line-chart-parts'

describe('curveValueAxis', () => {
  const extent: [number, number] = [8_160_000, 12_339_900]

  it('puts the scale on the right', () => {
    const axis = curveValueAxis(formatCompactEuros, extent, { height: 240 })
    expect(axis.orientation).toBe('right')
    expect(axis.ticks?.every((tick, i) => axis.tickFormatter(tick, i))).toBe(
      true,
    )
  })

  it("leaves out the figure the latest value's tag would cover", () => {
    const axis = curveValueAxis(formatCompactEuros, extent, {
      tagValue: 12_339_900,
      height: 240,
    })
    const shown = (axis.ticks as number[]).filter((tick, i) =>
      axis.tickFormatter(tick, i),
    )
    expect(shown).not.toContain(12_000_000)
    expect(shown).toContain(10_000_000)
  })

  it('clears a wider share of a short chart', () => {
    const axis = curveValueAxis(formatCompactEuros, [0, 300_000], {
      tagValue: 267_200,
      height: 140,
    })
    expect(axis.tickFormatter(300_000, 0)).toBe('')
    expect(axis.tickFormatter(100_000, 0)).not.toBe('')
  })
})

describe('latestValue', () => {
  const rows = [
    { month: '2026-01', value: 100, other: 5 },
    { month: '2026-02', value: 120, other: 6 },
    { month: '2026-03', value: null, other: 7 },
  ]

  it('is the last known value of the only curve', () => {
    expect(latestValue(rows, ['value'])).toBe(120)
  })

  it('is nothing with several curves', () => {
    expect(latestValue(rows, ['value', 'other'])).toBeUndefined()
  })
})

describe('latestValueElements', () => {
  afterEach(() => setDiscreet(false))

  it('tags the latest value', () => {
    expect(
      latestValueElements(12_339_900, 'value', formatCompactEuros),
    ).not.toBeNull()
  })

  it('shows nothing in the discreet mode, like the scale', () => {
    setDiscreet(true)
    expect(
      latestValueElements(12_339_900, 'value', formatCompactEuros),
    ).toBeNull()
  })

  it('shows nothing without a value', () => {
    expect(
      latestValueElements(undefined, 'value', formatCompactEuros),
    ).toBeNull()
  })
})

describe('chartMargin', () => {
  it('keeps room on the right for the tag', () => {
    expect(chartMargin(undefined, true).right).toBeGreaterThan(
      chartMargin(undefined).right,
    )
  })
})
