import { describe, expect, it } from 'vitest'
import {
  heldText,
  readQuantity,
  titlesWord,
  typedQuantity,
  worthCents,
} from './holding'

describe('how many one holds (#1955)', () => {
  it('keeps what can be a quantity, with a comma', () => {
    expect(typedQuantity('12.5')).toBe('12,5')
    expect(typedQuantity('1 200')).toBe('1 200')
    expect(typedQuantity('')).toBe('')
    expect(typedQuantity('12,5,1')).toBeNull()
    expect(typedQuantity('-3')).toBeNull()
  })

  it('reads one above zero, exactly', () => {
    expect(readQuantity('1 200,50')).toBe('1200.5')
    expect(readQuantity('0,000000000000000001')).toBe('0.000000000000000001')
    expect(readQuantity('0,0')).toBeNull()
    expect(readQuantity('')).toBeNull()
  })

  it('computes what it is worth like the API, half to even', () => {
    expect(worthCents('5', '612.4')).toBe(306_200)
    expect(worthCents('3.5', '21.005')).toBe(7_352)
    expect(worthCents('1', '0.125')).toBe(12)
    expect(worthCents('1', '0.135')).toBe(14)
    expect(worthCents('0.1', '0.2')).toBe(2)
  })

  it('says it in a few words', () => {
    expect(heldText('5', '612.4')).toBe('5 × 612,40\u00a0€')
    expect(heldText('1.5', null)).toBe('1,5 titre')
    expect(heldText('12', null)).toBe('12 titres')
    expect(titlesWord(null)).toBe('titre')
  })
})
