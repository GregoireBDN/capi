import { describe, expect, it } from 'vitest'
import { isRecurringIcon, readRecurringIcon } from './item-icon'

describe('recurring item marks (#1217)', () => {
  it('accepts a logo slug, a category icon and the initial', () => {
    expect(isRecurringIcon('brand:netflix')).toBe(true)
    expect(isRecurringIcon('brand:1password')).toBe(true)
    expect(isRecurringIcon('icon:train-front')).toBe(true)
    expect(isRecurringIcon('monogram')).toBe(true)
  })

  it('refuses anything else', () => {
    for (const value of [
      '',
      'brand:',
      'brand:Net Flix',
      'icon:',
      'icon:Tv',
      'logo:x',
    ]) {
      expect(isRecurringIcon(value)).toBe(false)
    }
  })

  it('reads a locked mark as automatic', () => {
    expect(readRecurringIcon('Verrouillé')).toBeNull()
    expect(readRecurringIcon(null)).toBeNull()
    expect(readRecurringIcon('icon:tv')).toBe('icon:tv')
  })
})
