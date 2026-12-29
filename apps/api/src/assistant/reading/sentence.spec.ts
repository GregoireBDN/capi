import { describe, expect, it } from 'vitest'
import { Sentence } from './sentence'

const taken = (text: string, words: string, after?: RegExp) => {
  const sentence = new Sentence(text)
  return sentence.takeWords(words, after) ? sentence.left : null
}

describe('the words taken out of a question', () => {
  it('takes whole words, where they stand', () => {
    expect(taken('Combien chez Uber Eats ?', 'uber eats')).toBe(
      'combien chez #',
    )
    expect(taken('totalement chez total', 'total')).toBe('totalement chez #')
    expect(taken('totalement', 'total')).toBeNull()
    expect(taken('combien', '')).toBeNull()
  })

  it('takes what comes before them too, when it must be there', () => {
    const at = /\b(?:chez|a la) $/
    expect(taken('mon total chez total', 'total', at)).toBe('mon total #')
    expect(taken('mon total', 'total', at)).toBeNull()
  })

  it('never reads a name as a pattern', () => {
    expect(taken('combien chez abc', 'a.c')).toBeNull()
    expect(taken('combien (', '(')).toBeNull()
  })
})
