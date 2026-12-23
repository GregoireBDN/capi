import { describe, expect, it } from 'vitest'
import {
  exactEuros,
  signedWholeEuros,
  typedAmount,
  typedCents,
  wholeEuros,
} from './money'

describe('amounts shown', () => {
  it('writes euros the French way', () => {
    expect(exactEuros(-123456)).toBe('−1\u202f234,56\u00a0€')
    expect(exactEuros(5)).toBe('0,05\u00a0€')
    expect(wholeEuros(123456789)).toBe('1\u202f234\u202f568\u00a0€')
    expect(signedWholeEuros(1250)).toBe('+13\u00a0€')
    expect(signedWholeEuros(20)).toBe('0\u00a0€')
  })
})

describe('typed amounts', () => {
  it.each([
    ['', 0],
    ['12', 1200],
    ['12,', 1200],
    ['12,5', 1250],
    ['0,07', 7],
    // 1.15 * 100 is not 115 as a float.
    ['1,15', 115],
  ])('reads « %s » as %i cents', (text, cents) => {
    expect(typedCents(text)).toBe(cents)
  })

  it('refuses what is not an amount', () => {
    expect(typedCents('1,234')).toBeNull()
    expect(typedAmount('12a')).toBeNull()
    expect(typedAmount('99999999')).toBeNull()
  })

  it('cleans the text of the field', () => {
    expect(typedAmount('1 234.5')).toBe('1234,5')
    expect(typedAmount('007')).toBe('7')
    expect(typedAmount('0,5')).toBe('0,5')
  })
})
