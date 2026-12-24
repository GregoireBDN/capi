import { describe, expect, it } from 'vitest'
import { markOf, markSuggestions, markValue } from './subscription-mark'

const known = (name: string) => name === 'music'

describe('markOf', () => {
  it('finds the logo from the name when nothing is chosen', () => {
    expect(markOf('Netflix Premium', null, known)).toMatchObject({
      kind: 'brand',
      brand: { slug: 'netflix' },
    })
    expect(markOf('Loyer', null, known)).toEqual({ kind: 'monogram' })
  })

  it("keeps the owner's choice while it is still known", () => {
    expect(markOf('Netflix', 'monogram', known)).toEqual({ kind: 'monogram' })
    expect(markOf('Loyer', 'icon:music', known)).toEqual({
      kind: 'icon',
      name: 'music',
    })
    expect(markOf('Loyer', 'brand:spotify', known)).toMatchObject({
      brand: { slug: 'spotify' },
    })
  })

  it('falls back when the chosen icon or brand is gone', () => {
    expect(markOf('Loyer', 'icon:gone', known)).toEqual({ kind: 'monogram' })
    expect(markOf('Loyer', 'brand:gone', known)).toEqual({ kind: 'monogram' })
  })
})

describe('markValue', () => {
  it('is what markOf reads back', () => {
    for (const stored of ['monogram', 'icon:music', 'brand:spotify']) {
      expect(markValue(markOf('Loyer', stored, known))).toBe(stored)
    }
  })
})

describe('markSuggestions', () => {
  it('offers the initial, the logo found and the category icon', () => {
    const current = markOf('Spotify', null, known)
    expect(markSuggestions('Spotify', 'music', current).map(markValue)).toEqual(
      ['monogram', 'brand:spotify', 'icon:music'],
    )
  })

  it('adds the current choice when it is none of them', () => {
    const current = markOf('Loyer', 'brand:netflix', known)
    expect(markSuggestions('Loyer', null, current).map(markValue)).toEqual([
      'monogram',
      'brand:netflix',
    ])
  })
})
