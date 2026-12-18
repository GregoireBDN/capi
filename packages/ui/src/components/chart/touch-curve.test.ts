import { describe, expect, it } from 'vitest'

import { valuesAt } from './touch-curve'

describe('valuesAt (#1091)', () => {
  const rows = [
    { date: '2026-10-31', value: 100, statement: 90 },
    { date: '2026-11-30', value: 150, statement: null },
  ]

  it('gives each series its value in the row, else its latest before', () => {
    expect(valuesAt(rows, ['value', 'statement'], 1)).toEqual({
      value: 150,
      statement: 90,
    })
  })

  it('leaves out a series with no value yet', () => {
    expect(valuesAt([{ date: 'x', value: null }], ['value'], 0)).toEqual({})
  })
})
