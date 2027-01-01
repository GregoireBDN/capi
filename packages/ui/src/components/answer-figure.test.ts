import { describe, expect, it } from 'vitest'

import { HIDDEN_AMOUNT } from '../lib/discreet'
import { besideSize, wholeEuros } from './answer-figure'

const nb = ' '

describe('AnswerFigure whole euros (#1162)', () => {
  it('rounds a formatted amount to the euro, half up', () => {
    expect(wholeEuros('1 248,60 €')).toBe(`1${nb}249${nb}€`)
    expect(wholeEuros('2 678,40 €')).toBe(`2${nb}678${nb}€`)
    expect(wholeEuros('12,50 €')).toBe(`13${nb}€`)
    expect(wholeEuros('12,49 €')).toBe(`12${nb}€`)
    expect(wholeEuros('0,5 €')).toBe(`1${nb}€`)
  })

  it('carries into a new thousands group', () => {
    expect(wholeEuros('999,60 €')).toBe(`1${nb}000${nb}€`)
  })

  it('keeps the sign, except on zero', () => {
    expect(wholeEuros('−16,99 €')).toBe(`−17${nb}€`)
    expect(wholeEuros('+17 158,20 €')).toBe(`+17${nb}158${nb}€`)
    expect(wholeEuros('−0,40 €')).toBe(`0${nb}€`)
  })

  it('writes the thousands gap of a whole amount as a no-break space', () => {
    expect(wholeEuros('58 020 €')).toBe(`58${nb}020${nb}€`)
  })

  it('leaves counts, percentages, dashes and hidden amounts alone', () => {
    expect(wholeEuros('5')).toBe('5')
    expect(wholeEuros('+3,5')).toBe('+3,5')
    expect(wholeEuros('42 %')).toBe('42 %')
    expect(wholeEuros('')).toBe('')
    expect(wholeEuros('—')).toBe('—')
    expect(wholeEuros(`${HIDDEN_AMOUNT} €`)).toBe(`${HIDDEN_AMOUNT} €`)
  })
})

describe('a figure that shares its line (#1896)', () => {
  const cqi = (text: string) =>
    Number(/([\d.]+)cqi/.exec(besideSize(text, 'page'))?.[1])

  it('is never wider than the room left beside it', () => {
    // Measured on the font: 3.126em and 3.606em.
    expect(cqi(`10${nb}819${nb}€`) * 3.126).toBeLessThanOrEqual(100)
    expect(cqi(`888${nb}888${nb}€`) * 3.606).toBeLessThanOrEqual(100)
  })

  it('keeps its usual size at most', () => {
    expect(besideSize(`5${nb}€`, 'page')).toMatch(/^min\(56px, /)
    expect(besideSize(`5${nb}€`, 'card')).toMatch(/^min\(50px, /)
  })
})
