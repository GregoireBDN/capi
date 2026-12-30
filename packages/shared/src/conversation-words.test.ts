import { describe, expect, it } from 'vitest'
import type { ConversationReply, Turn } from './conversation'
import {
  askedAfter,
  changesOf,
  leftOutWords,
  piecesOf,
} from './conversation-words'

const checking = {
  name: 'Compte courant',
  words: 'Compte courant',
  accountId: 'checking',
  accountType: null,
}
const october = {
  name: 'Octobre',
  words: 'en octobre',
  from: '2026-10-01',
  to: '2026-10-31',
  unit: 'month',
}

const turn = (
  question: string,
  read: Partial<ConversationReply['read']> = {},
  rest: Partial<Turn<ConversationReply>> = {},
): Turn<ConversationReply> => ({
  id: 0,
  question,
  state: 'answered',
  reply: {
    shape: 'figure',
    about: null,
    read: { account: null, period: null, unused: [], unknown: null, ...read },
    choices: [],
    followUps: [],
    knownUntil: null,
  },
  ...rest,
})

const QUESTION = 'Mes dépenses en ligne avec ma carte resto en novembre ?'
const READ = {
  account: { said: 'ma carte resto', others: [checking] },
  period: { said: 'en novembre', others: [october] },
  unused: ['en ligne'],
  unknown: null,
}

describe('piecesOf', () => {
  it('cuts a question where its words were read', () => {
    expect(piecesOf(turn(QUESTION, READ))).toEqual([
      { text: 'Mes dépenses ' },
      { text: 'en ligne', part: 'unused' },
      { text: ' avec ' },
      { text: 'ma carte resto', part: 'account' },
      { text: ' ' },
      { text: 'en novembre', part: 'period' },
      { text: '\u00a0?' },
    ])
  })

  it('says what was tapped in their place', () => {
    const changed = turn(QUESTION, READ, {
      instead: { account: checking, period: october },
    })
    expect(
      piecesOf(changed)
        .map(({ text }) => text)
        .join(''),
    ).toBe('Mes dépenses en ligne avec Compte courant en octobre\u00a0?')
  })

  it('leaves a question whole when there is nothing to say', () => {
    expect(piecesOf(turn('Mes dépenses'))).toEqual([{ text: 'Mes dépenses' }])
    expect(
      piecesOf(turn('Mes dépenses', {}, { state: 'asking', reply: null })),
    ).toEqual([{ text: 'Mes dépenses' }])
  })

  it('looks for whole words, and never twice for the same ones', () => {
    expect(
      piecesOf(turn('Mes promos pro', { unused: ['pro', 'promo', 'absent'] })),
    ).toEqual([{ text: 'Mes promos ' }, { text: 'pro', part: 'unused' }])
    expect(
      piecesOf(turn('En ligne', { unused: ['En ligne', 'ligne'] })),
    ).toEqual([{ text: 'En ligne', part: 'unused' }])
  })
})

describe('a word nobody told Capi of (#1712)', () => {
  it('is one the user can explain, among those left out', () => {
    const asked = turn('Combien en ligne à la salle', {
      unused: ['en ligne', 'à la salle'],
      unknown: 'la salle',
    })
    expect(piecesOf(asked).filter(({ part }) => part)).toEqual([
      { text: 'en ligne', part: 'unused' },
      { text: 'à la salle', part: 'unused', learnable: true },
    ])
  })

  it('is asked again as it was, once explained, then once forgotten', () => {
    const learnt = { id: 'w', word: 'la salle', name: 'Basic-Fit' }
    const asked = turn(QUESTION, READ, { instead: { account: checking } })
    const again = { question: QUESTION, instead: { account: checking } }
    expect(askedAfter(asked, learnt)).toMatchObject({ ...again, learnt })
    expect(askedAfter(asked, null)).toMatchObject({ ...again, learnt: null })
  })
})

describe('changesOf', () => {
  it('asks the same question, what was changed before kept', () => {
    const changed = turn(QUESTION, READ, { instead: { account: checking } })
    expect(changesOf(changed, 'period')).toEqual([
      {
        name: 'Octobre',
        asking: {
          question: QUESTION,
          choice: undefined,
          instead: { account: checking, period: october },
        },
      },
    ])
    expect(changesOf(turn('Mes dépenses'), 'account')).toEqual([])
  })
})

describe('leftOutWords', () => {
  it('names what the answer leaves out', () => {
    expect(leftOutWords([])).toBeNull()
    expect(leftOutWords(['en ligne', 'avec Léa'])).toBe(
      'Sans « en ligne » ni « avec Léa »',
    )
  })
})
