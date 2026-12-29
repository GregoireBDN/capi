import { describe, expect, it } from 'vitest'
import { hiddenInk } from './hidden-ink'

const theme = {
  foreground: 'ink',
  good: 'green',
  bad: 'calm red',
  income: 'blue',
  expense: 'pale blue',
  over: 'orange',
  amber: 'amber',
  destructive: 'red',
}

describe('the colour of a hidden amount', () => {
  it('never tells money in from money out', () => {
    for (const color of ['green', 'calm red', 'amber', 'red', 'orange'])
      expect(hiddenInk(color, theme)).toBe('ink')
  })

  it('stays the text’s own when it tells nothing', () => {
    expect(hiddenInk('grey', theme)).toBeUndefined()
    expect(hiddenInk('white', theme)).toBeUndefined()
    expect(hiddenInk(undefined, theme)).toBeUndefined()
  })
})
