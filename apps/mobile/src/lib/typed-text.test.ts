import { describe, expect, it } from 'vitest'
import { typedText } from './typed-text'

describe('typedText', () => {
  it('cleans the text of the field', () => {
    expect(typedText('1 234.5')).toBe('1234,5')
    expect(typedText('007')).toBe('7')
    expect(typedText('0,5')).toBe('0,5')
    expect(typedText('0')).toBe('0')
    expect(typedText('')).toBe('')
  })

  it('refuses what is not an amount', () => {
    expect(typedText('12a')).toBeNull()
    expect(typedText('99999999')).toBeNull()
  })
})
