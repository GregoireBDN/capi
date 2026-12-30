import { describe, expect, it } from 'vitest'
import { answerDay } from './answer-day'

const about = (month: string | null) => ({ link: { operations: { month } } })

describe('answerDay', () => {
  it('leaves the month out when the answer says it', () => {
    expect(answerDay('2026-12-05', about('2026-12'), '2026')).toEqual({
      day: '5',
      month: null,
      year: null,
      spoken: '5 déc.',
    })
  })

  it('names the month when the answer covers several', () => {
    expect(answerDay('2026-11-01', about(null), '2026')).toEqual({
      day: '1',
      month: 'nov.',
      year: null,
      spoken: '1er nov.',
    })
    expect(answerDay('2026-11-28', { link: null }, '2026').month).toBe('nov.')
  })

  it('names the year when it is another one', () => {
    expect(answerDay('2025-12-28', about(null), '2026')).toMatchObject({
      month: 'déc.',
      year: '2025',
      spoken: '28 déc. 2025',
    })
  })
})
