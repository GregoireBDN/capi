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
  formatWholeEuros,
} from '@capi/shared/money'

/** Intl uses (narrow) no-break spaces in fr-FR; compare with plain spaces. */
const spaces = (text: string) => text.replace(/\s/g, ' ')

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
