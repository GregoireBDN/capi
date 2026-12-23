import { describe, expect, it } from 'vitest'
import { newPasswordProblem } from './password'

describe('newPasswordProblem', () => {
  it.each([
    ['onze-lettre', 'Au moins 12 caractères'],
    ['douze-lettre', null],
    ['a'.repeat(72), null],
    ['a'.repeat(73), /^Trop long/],
    // 36 accents fill the 72 bytes, one more letter is too many.
    ['é'.repeat(36), null],
    [`${'é'.repeat(36)}a`, /^Trop long/],
    ['😀'.repeat(18), null],
    ['😀'.repeat(19), /^Trop long/],
  ])('%s', (password, problem) => {
    const said = newPasswordProblem(password)
    if (problem instanceof RegExp) expect(said).toMatch(problem)
    else expect(said).toBe(problem)
  })
})
