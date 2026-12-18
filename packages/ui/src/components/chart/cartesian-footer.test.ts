import { afterEach, describe, expect, it } from 'vitest'

import { HIDDEN_AMOUNT, setDiscreet } from '../../lib/discreet'
import { legendFigureValues } from './cartesian-footer'
import { formatWholeEuros } from './format'

const data = [
  { date: '2026-10-31', value: 100_00, statement: 90_00 },
  { date: '2026-11-30', value: 150_00, statement: null },
  { date: '2026-12-15', value: 175_00, statement: null },
]

describe('legendFigureValues (#1091)', () => {
  afterEach(() => setDiscreet(false))

  it('writes each series’ latest value, skipping missing ones', () => {
    expect(
      legendFigureValues({
        data,
        index: 'date',
        keys: ['value', 'statement'],
        valueFormatter: formatWholeEuros,
      }),
    ).toEqual({
      value: formatWholeEuros(175_00),
      statement: formatWholeEuros(90_00),
    })
  })

  it('writes the selected row’s values, none for a series missing there', () => {
    expect(
      legendFigureValues({
        data,
        index: 'date',
        keys: ['value', 'statement'],
        valueFormatter: formatWholeEuros,
        selected: '2026-11-30',
      }),
    ).toEqual({ value: formatWholeEuros(150_00) })
  })

  it('hides the figures in discreet mode, never the series', () => {
    setDiscreet(true)
    expect(
      legendFigureValues({
        data,
        index: 'date',
        keys: ['value'],
        valueFormatter: formatWholeEuros,
      }),
    ).toEqual({ value: HIDDEN_AMOUNT })
  })
})
