import { describe, expect, it } from 'vitest'
import {
  flowShare,
  isBlockKey,
  partName,
  sortedParts,
  takenNote,
} from './money-flow'

describe('the money flow in words', () => {
  it('names a part by its category, its key, then « Sans catégorie »', () => {
    expect(partName({ key: 'c1', name: 'Courses' })).toBe('Courses')
    expect(partName({ key: 'savings', name: null })).toBe('Épargne')
    expect(partName({ key: 'c2', name: null })).toBe('Sans catégorie')
  })

  it('writes a share, never of an empty total', () => {
    expect(flowShare(250, 1000)).toBe('25 %')
    expect(flowShare(250, 0)).toBeUndefined()
  })

  it('says what was taken beside the income', () => {
    expect(takenNote([])).toBe('')
    expect(
      takenNote([
        { key: 'reserves', amountCents: 20_000 },
        { key: 'balance', amountCents: 5_000 },
      ]),
    ).toBe('+ 200\u00a0€ pris en réserve · + 50\u00a0€ pris sur le compte')
  })

  it('knows a block of the flow', () => {
    expect(isBlockKey('everyday')).toBe(true)
    expect(isBlockKey('income')).toBe(false)
  })

  it('puts the biggest part first', () => {
    const { parts, biggest } = sortedParts([
      { amountCents: 10 },
      { amountCents: 30 },
    ])
    expect(parts.map((p) => p.amountCents)).toEqual([30, 10])
    expect(biggest).toBe(30)
    expect(sortedParts([]).biggest).toBe(0)
  })
})
