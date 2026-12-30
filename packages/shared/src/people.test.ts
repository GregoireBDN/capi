import { describe, expect, it } from 'vitest'
import { wordsCount } from './people'

describe('wordsCount (#1783)', () => {
  it('counts the words in everyday words', () => {
    expect(wordsCount([])).toBe('Aucun')
    expect(wordsCount(['SAM'])).toBe('1 mot')
    expect(wordsCount(['SAM', 'MARTIN S', 'S M'])).toBe('3 mots')
  })
})
