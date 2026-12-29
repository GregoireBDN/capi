import { ASSISTANT_EXAMPLES, ASSISTANT_STARTERS } from '@capi/shared/ask-capi'
import { describe, expect, it } from 'vitest'
import { foldForMatch } from '#/common/fold-for-match'
import { runExam } from './exam/exam'
import { EXAM_PHRASES } from './exam/phrases'
import { INTENT_IDS } from './intents'
import { EXAMPLE_PHRASES } from './phrases'
import { recogniseByWords } from './recognise'

describe('the example phrases', () => {
  it('gives every request at least ten', () => {
    const few = INTENT_IDS.filter(
      (id) => EXAMPLE_PHRASES.filter(({ intent }) => intent === id).length < 10,
    )
    expect(few).toEqual([])
  })

  it('never gives the same phrase to two requests', () => {
    const seen = EXAMPLE_PHRASES.map(({ text }) => foldForMatch(text))
    expect(seen.filter((text, at) => seen.indexOf(text) !== at)).toEqual([])
  })
})

describe('the exam', () => {
  it('asks at least two phrases of every request', () => {
    const few = INTENT_IDS.filter(
      (id) =>
        EXAM_PHRASES.filter(({ expected }) => expected.includes(id)).length < 2,
    )
    expect(few).toEqual([])
  })

  it('holds no example phrase: it would mark its own lesson', () => {
    const learnt = new Set(
      EXAMPLE_PHRASES.map(({ text }) => foldForMatch(text)),
    )
    expect(
      EXAM_PHRASES.filter(({ text }) => learnt.has(foldForMatch(text))),
    ).toEqual([])
  })

  // Floors a little under the 2026-12-29 scores: 74 % and 89 %. A change
  // that lowers them is a change to look at, not a floor to lower.
  it('is passed by words alone', () => {
    const { asked, first, offered, sureAndWrong } = runExam(recogniseByWords)
    expect(first / asked).toBeGreaterThanOrEqual(0.72)
    expect(offered / asked).toBeGreaterThanOrEqual(0.88)
    expect(sureAndWrong / asked).toBeLessThanOrEqual(0.05)
  })
})

describe('recogniseByWords', () => {
  it('understands every question Capi suggests', () => {
    expect(
      ASSISTANT_STARTERS.map((one) => recogniseByWords(one).intent),
    ).toEqual(['spending', 'budget', 'subscriptions', 'todo'])
    expect(
      ASSISTANT_STARTERS.map((one) => recogniseByWords(one).confidence),
    ).not.toContain('lost')
  })

  it('understands each example of the empty conversation', () => {
    const heard = ASSISTANT_EXAMPLES.map(({ question }) =>
      recogniseByWords(question),
    )
    expect(heard.map(({ intent }) => intent)).toEqual([
      'spending',
      'budget',
      'subscriptions',
      'net_worth',
      'owed',
      'ask_claude',
    ])
    expect(heard.map(({ confidence }) => confidence)).not.toContain('lost')
  })

  it('is lost, and says so, when nothing looks like an example', () => {
    expect(recogniseByWords('zzz')).toEqual({
      intent: null,
      confidence: 'lost',
      choices: [],
    })
  })
})
