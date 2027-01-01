import { describe, expect, it } from 'vitest'
import { ASSISTANT_QUESTION_MAX } from './ask-capi'
import { isQuiet, wordsAfter } from './dictation'

describe('a question said aloud', () => {
  it('comes after what was typed, one space between', () => {
    expect(wordsAfter('', ['combien'])).toBe('combien')
    expect(wordsAfter('alors ', [' combien', ' chez Picard '])).toBe(
      'alors combien chez Picard',
    )
    expect(wordsAfter('alors', ['', ' '])).toBe('alors')
  })

  it('is never longer than a typed one', () => {
    expect(wordsAfter('', ['mot '.repeat(500)])).toHaveLength(
      ASSISTANT_QUESTION_MAX,
    )
  })

  it('has nothing to say of a silence', () => {
    expect(isQuiet('no-speech')).toBe(true)
    expect(isQuiet('aborted')).toBe(true)
    expect(isQuiet('not-allowed')).toBe(false)
  })
})
