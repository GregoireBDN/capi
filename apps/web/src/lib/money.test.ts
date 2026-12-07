import { afterEach, describe, expect, it } from 'vitest'
import {
  DISCREET_STORAGE_KEY,
  HIDDEN_AMOUNT,
  loadDiscreet,
  setDiscreet,
} from '@capi/ui/lib/discreet'
import {
  formatCalendarDate,
  formatCents,
  formatSignedWholeEuros,
  formatUnsignedZero,
  formatWholeEuros,
} from './money'

/** Intl uses (narrow) no-break spaces in fr-FR; compare with plain spaces. */
const spaces = (text: string) => text.replace(/\s/g, ' ')

describe('money', () => {
  it('formats integer cents as euros only at display', () => {
    expect(spaces(formatCents(123456))).toBe('1 234,56 €')
    expect(spaces(formatCents(-1250))).toBe('-12,50 €')
    expect(spaces(formatCents(5))).toBe('0,05 €')
    expect(spaces(formatCents(0))).toBe('0,00 €')
  })

  it('never prints a signed zero', () => {
    expect(spaces(formatCents(-0))).toBe('0,00 €')
    expect(spaces(formatCents(-0.4))).toBe('0,00 €')
    expect(spaces(formatCents(-1))).toBe('-0,01 €')
  })

  it('drops the sign of anything that rounds to zero', () => {
    const whole = new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR',
      maximumFractionDigits: 0,
    })
    expect(spaces(formatUnsignedZero(whole, -0.4))).toBe('0 €')
    expect(spaces(formatUnsignedZero(whole, -0.6))).toBe('-1 €')
    expect(spaces(formatUnsignedZero(whole, Number.NaN))).toBe('NaN €')
  })

  it('formats calendar dates without a time zone shift', () => {
    expect(spaces(formatCalendarDate('2026-01-01'))).toBe('1 janv. 2026')
    expect(spaces(formatCalendarDate('2026-12-31'))).toBe('31 déc. 2026')
  })
})

describe('« Mode discret » (#888)', () => {
  afterEach(() => {
    setDiscreet(false)
  })

  it('hides every amount behind the same fixed placeholder', () => {
    setDiscreet(true)
    for (const text of [
      formatCents(123456),
      formatCents(-5),
      formatWholeEuros(99_999_999),
      formatSignedWholeEuros(-6000),
    ]) {
      expect(text).toBe(HIDDEN_AMOUNT)
    }
  })

  it('leaves dates alone and shows amounts again once off', () => {
    setDiscreet(true)
    expect(formatCalendarDate('2026-11-03')).toBe('3 nov. 2026')
    setDiscreet(false)
    expect(spaces(formatCents(123456))).toBe('1 234,56 €')
  })

  it('is remembered on this device only', () => {
    setDiscreet(true)
    expect(localStorage.getItem(DISCREET_STORAGE_KEY)).toBe('1')
    setDiscreet(false)
    expect(localStorage.getItem(DISCREET_STORAGE_KEY)).toBeNull()
    localStorage.setItem(DISCREET_STORAGE_KEY, '1')
    loadDiscreet()
    expect(formatCents(100)).toBe(HIDDEN_AMOUNT)
  })
})
