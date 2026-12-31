import { describe, expect, it } from 'vitest'
import { figureInHead, headFold, headWords } from './head-figure'

describe('figureInHead', () => {
  it('is none while every figure is in sight', () => {
    expect(figureInHead([])).toBeNull()
  })

  it('is the last one passed, in whatever order they were told', () => {
    const cash = { at: 180, value: '100 €', name: 'Liquidités' }
    const invested = { at: 900, value: '200 €', name: 'Investissements' }
    expect(figureInHead([invested, cash])).toBe(invested)
    expect(figureInHead([cash])).toBe(cash)
  })
})

describe('headWords', () => {
  const figure = { value: '100 €', name: 'Liquidités' }

  it('keeps the month over a figure’s name', () => {
    expect(headWords({ figure, month: true })).toBeNull()
  })

  it('gives the month’s place to the day being read', () => {
    const day = { value: '−10 €', name: 'Lundi 28 déc.', leads: true }
    expect(headWords({ figure: day, month: true })).toBe('Lundi 28 déc.')
  })

  it('names the figure, else says the page’s own words', () => {
    expect(headWords({ figure, month: false, words: 'Banque' })).toBe(
      'Liquidités',
    )
    expect(headWords({ figure: null, month: false, words: 'Banque' })).toBe(
      'Banque',
    )
    expect(headWords({ figure: null, month: false })).toBeNull()
  })
})

describe('headFold', () => {
  it('follows the page, and stops at one line', () => {
    const at = (moved: number) => headFold({ moved, room: 68, farthest: 900 })
    expect([at(-40), at(0), at(34), at(68), at(500)]).toEqual([
      0, 0, 0.5, 1, 1,
    ])
  })

  it('stays whole on a page too short to fold it', () => {
    expect(headFold({ moved: 30, room: 68, farthest: 30 })).toBe(0)
  })
})
