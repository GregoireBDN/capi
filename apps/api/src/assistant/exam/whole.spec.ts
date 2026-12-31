import { describe, expect, it } from 'vitest'
import { freshCases } from './cases/fresh'
import { laterCases } from './cases/later'
import { unseenCases } from './cases/unseen'
import { runWholeExam } from './whole'

/**
 * The whole reading, on every use case. One sentence per mistake, so that a
 * failure says what is not understood any more.
 */
const mistakesOf = ({ mistakes }: ReturnType<typeof runWholeExam>) =>
  mistakes.map(({ ask, got, wrong }) => `${ask} (${got}) ${wrong.join(', ')}`)

describe('the use cases', () => {
  // They are what the reading was written with: a lesson, not a measure. A
  // use case that stops being understood is looked at, never taken out.
  it('are all read whole, and what goes on from them', () => {
    expect(mistakesOf(runWholeExam())).toEqual([])
  })

  // Written once the reading was finished: 76 of 101 were right the first
  // time, 34 with the reading before it (2026-12-29).
  it('are read as well in words it was not written with', () => {
    const score = runWholeExam(freshCases, [])
    expect(mistakesOf(score).length).toBeLessThanOrEqual(1)
  })

  // Two more sets, each marked before anything was changed for it: 123 of
  // 138 requests right the first time, then 97 of 109 (#1887).
  it.each([
    ['kept aside', unseenCases, 2],
    ['written later', laterCases, 2],
  ])('are read as well in those %s', (_, cases, most) => {
    expect(mistakesOf(runWholeExam(cases, [])).length).toBeLessThanOrEqual(most)
  })
})
