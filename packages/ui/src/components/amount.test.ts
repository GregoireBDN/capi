import { afterEach, describe, expect, it } from 'vitest'

import { setDiscreet } from '../lib/discreet'
import { HIDDEN_AMOUNT } from '../lib/discreet'
import { amountText } from '@capi/shared/amount-text'

const text = (value: string) => value.replace(/\s/g, ' ')

describe('amountText', () => {
  afterEach(() => setDiscreet(false))

  it('writes the sign always by default, the typographic minus', () => {
    expect(text(amountText(123456))).toBe('+1 234,56 €')
    expect(text(amountText(-1250))).toBe('−12,50 €')
    expect(text(amountText(0))).toBe('0,00 €')
  })

  it('writes only a minus, or no sign', () => {
    expect(text(amountText(1250, { sign: 'negative' }))).toBe('12,50 €')
    expect(text(amountText(-1250, { sign: 'negative' }))).toBe('−12,50 €')
    expect(text(amountText(-1250, { sign: 'none' }))).toBe('12,50 €')
  })

  it('drops the cents when asked, or only when there are none', () => {
    expect(text(amountText(123456, { whole: true }))).toBe('+1 235 €')
    expect(text(amountText(-3000, { whole: 'auto' }))).toBe('−30 €')
    expect(text(amountText(-3050, { whole: 'auto' }))).toBe('−30,50 €')
    // Rounds to zero: no sign.
    expect(text(amountText(-40, { whole: true }))).toBe('0 €')
  })

  it('hides the amount and its sign in discreet mode', () => {
    setDiscreet(true)
    expect(amountText(-1250)).toBe(HIDDEN_AMOUNT)
    expect(amountText(1250, { whole: true })).toBe(HIDDEN_AMOUNT)
  })
})
