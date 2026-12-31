import { describe, expect, it } from 'vitest'
import { defaultDirection, directionAfterKind } from './manual-entry'

describe('the side of an entry by hand', () => {
  it('starts out, but for a revenue', () => {
    expect(defaultDirection('income')).toBe('in')
    expect(defaultDirection('expense')).toBe('out')
    expect(defaultDirection('transfer')).toBe('out')
  })

  it('follows a revenue in, whatever it was', () => {
    expect(directionAfterKind('income', { own: 'out', current: 'out' })).toBe(
      'in',
    )
  })

  it('gives an expense back its own side: money in is a refund (#1834)', () => {
    expect(directionAfterKind('expense', { own: 'in', current: 'in' })).toBe(
      'in',
    )
    expect(directionAfterKind('expense', { own: 'out', current: 'in' })).toBe(
      'out',
    )
  })

  it('leaves a transfer on the side it has', () => {
    expect(directionAfterKind('transfer', { own: 'out', current: 'in' })).toBe(
      'in',
    )
  })
})
