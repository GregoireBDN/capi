import { describe, expect, it } from 'vitest'
import type { ConversationReply, Turn } from './conversation'
import { FEEDBACK_TEXT_MAX } from './feedback'
import {
  EXPECTED_MAX,
  WRONG_QUESTION_MAX,
  missedQuestion,
  wrongAnswerText,
} from './wrong-answer'

type Asked = Turn<ConversationReply>
type Read = ConversationReply['read']

const NOTHING: Read = { account: null, period: null, unused: [], unknown: null }

const asked = (question: string, more: Partial<Asked> = {}): Asked => ({
  id: 0,
  state: 'answered',
  question,
  reply: {
    shape: 'figure',
    about: {},
    read: NOTHING,
    choices: [],
    followUps: [],
    knownUntil: null,
  },
  ...more,
})

describe('the question an answer missed (#1715)', () => {
  it('is what the bubble says, the changed word in it', () => {
    const october = {
      name: 'Octobre',
      words: 'en octobre',
      from: '2026-10-01',
      to: '2026-10-31',
      unit: 'month',
    }
    const turn = asked('mes courses en novembre ?', {
      instead: { period: october },
    })
    const read = {
      ...NOTHING,
      period: { said: 'en novembre', others: [october] },
    }
    const reply = { ...turn.reply!, read }
    expect(missedQuestion([{ ...turn, reply }], { ...turn, reply })).toBe(
      'mes courses en octobre ?',
    )
  })

  it('says which choice was tapped', () => {
    const turn = asked('mon prêt', {
      choice: { intent: 'subscriptions', label: 'Vos abonnements' },
    })
    expect(missedQuestion([turn], turn)).toBe('mon prêt › Vos abonnements')
  })

  it('takes the questions it goes on from, and no other', () => {
    const turns = [
      asked('mes comptes'),
      asked('mes courses en novembre'),
      asked('Et en octobre ?'),
      asked('Et sur 6 mois ?'),
    ]
    expect(missedQuestion(turns, turns[1])).toBe('mes courses en novembre')
    expect(missedQuestion(turns, turns[3])).toBe(
      'mes courses en novembre\nEt en octobre ?\nEt sur 6 mois ?',
    )
    expect(missedQuestion([turns[2]], turns[2])).toBe('Et en octobre ?')
  })
})

describe('what is sent of it', () => {
  it('is the question alone, or with what was expected', () => {
    expect(wrongAnswerText(' mes courses ', '  ')).toBe('mes courses')
    expect(wrongAnswerText('mes courses', 'Le mois dernier')).toBe(
      'mes courses\n\nAttendu : Le mois dernier',
    )
  })

  it('always fits what the API takes', () => {
    const longest = wrongAnswerText(
      'a'.repeat(WRONG_QUESTION_MAX),
      'b'.repeat(EXPECTED_MAX),
    )
    expect(longest).toHaveLength(FEEDBACK_TEXT_MAX)
  })
})
