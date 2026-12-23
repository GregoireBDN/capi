import { describe, expect, it } from 'vitest'
import { amountText } from './amount-text'

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, ' ')

describe('amountText', () => {
  it('writes the side of an amount', () => {
    expect(plain(amountText(1250))).toBe('+12,50 €')
    expect(plain(amountText(-1250))).toBe('−12,50 €')
    expect(plain(amountText(1250, { sign: 'negative' }))).toBe('12,50 €')
    expect(plain(amountText(-1250, { sign: 'none' }))).toBe('12,50 €')
  })

  it('gives zero no side, also once rounded', () => {
    expect(plain(amountText(0))).toBe('0,00 €')
    expect(plain(amountText(-40, { whole: true }))).toBe('0 €')
  })

  it('drops the cents when asked, or when there are none', () => {
    expect(plain(amountText(-123456, { whole: true }))).toBe('−1 235 €')
    expect(plain(amountText(3000, { whole: 'auto' }))).toBe('+30 €')
    expect(plain(amountText(3050, { whole: 'auto' }))).toBe('+30,50 €')
  })
})
