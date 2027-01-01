import { describe, expect, it, vi } from 'vitest'
import {
  chartMonths,
  choicesOf,
  converse,
  givenTurn,
  isAsking,
  isReplaced,
  lastDraft,
  lastSubject,
  nextTurn,
  operationsOf,
  periodSearch,
  pillsAfter,
  saidBy,
  saidFigure,
  statementsLine,
  talk,
} from './conversation'
import type { Asking, ConversationReply, Turn } from './conversation'

interface Reply {
  shape: string
  about: { intent: string } | null
  read: ConversationReply['read']
  choices: { intent: string; label: string }[]
  followUps: string[]
  draft?: { name: string } | null
  knownUntil: string | null
}

const reply = (rest: Partial<Reply> = {}): Reply => ({
  shape: 'figure',
  about: { intent: 'spending' },
  read: { account: null, period: null, unused: [], unknown: null },
  choices: [],
  followUps: [],
  knownUntil: null,
  ...rest,
})

const NONE: readonly Turn<Reply>[] = []

function ask(turns: readonly Turn<Reply>[], asking: Asking<Reply>) {
  return talk(turns, { type: 'ask', turn: nextTurn(turns, asking) })
}
function answered(
  turns: readonly Turn<Reply>[],
  question: string,
  rest?: Partial<Reply>,
) {
  const asked = ask(turns, { question })
  return talk(asked, {
    type: 'answer',
    turn: asked[asked.length - 1],
    reply: reply(rest),
  })
}

describe('the conversation (#1670)', () => {
  it('waits for one answer at a time, then keeps both', () => {
    const asked = ask(NONE, { question: 'Mes courses ?' })
    expect(isAsking(asked)).toBe(true)
    const [turn] = answered(NONE, 'Mes courses ?')
    expect(isAsking([turn])).toBe(false)
    expect(turn).toMatchObject({ question: 'Mes courses ?', state: 'answered' })
  })

  it('asks the same question on other days in place, from what came before', async () => {
    const first = answered(NONE, 'Mes courses', {
      about: { intent: 'before' },
    })
    const turns = answered(first, 'Et en novembre ?')
    const october = {
      name: 'Octobre',
      words: 'en octobre',
      from: '2026-10-01',
      to: '2026-10-31',
      unit: 'month',
    }
    const bodies: unknown[] = []
    let after = turns
    await converse<Reply>({
      turns,
      asking: { question: 'Et en novembre ?', instead: { period: october } },
      tell: (event) => {
        after = talk(after, event)
        // Its answer stays in sight until the new one comes.
        if (event.type === 'ask') expect(after.at(-1)?.reply).not.toBeNull()
      },
      send: (body) => {
        bodies.push(body)
        return Promise.resolve(reply({ shape: 'text' }))
      },
    })
    expect(after).toHaveLength(2)
    expect(after[1]).toMatchObject({ id: 1, reply: { shape: 'text' } })
    expect(bodies).toEqual([
      {
        question: 'Et en novembre ?',
        intent: undefined,
        previous: { intent: 'before' },
        instead: {
          period: { from: '2026-10-01', to: '2026-10-31', unit: 'month' },
        },
      },
    ])
  })

  it('asks a failed question again in place', () => {
    const asked = ask(NONE, { question: 'Mes courses ?' })
    const failed = talk(asked, { type: 'fail', turn: asked[0] })
    expect(failed[0].state).toBe('failed')
    const again = ask(failed, failed[0])
    expect(again).toHaveLength(1)
    expect(again[0]).toMatchObject({ id: 0, state: 'asking' })
  })

  it('starts over, and a late answer never lands in the new conversation', () => {
    const [late] = ask(NONE, { question: 'Mes courses ?' })
    expect(talk([late], { type: 'restart' })).toEqual([])
    const fresh = ask(NONE, { question: 'Mon budget ?' })
    const told = { type: 'answer', turn: late, reply: reply() } as const
    expect(talk(fresh, told)).toEqual(fresh)
  })

  it('sends the words with what came before, and says when none came', async () => {
    const first = answered(NONE, 'Mes courses ?')
    const events: string[] = []
    const sent: object[] = []
    const send = (body: object) => {
      sent.push(body)
      return sent.length > 1
        ? Promise.reject(new Error('offline'))
        : Promise.resolve(reply())
    }
    const tell = ({ type }: { type: string }) => void events.push(type)
    await converse({
      turns: first,
      asking: { question: 'Et en novembre ?' },
      tell,
      send,
    })
    await converse({
      turns: first,
      asking: { question: 'Et en octobre ?' },
      tell,
      send,
    })
    expect(events).toEqual(['ask', 'answer', 'ask', 'fail'])
    expect(sent[0]).toEqual({
      question: 'Et en novembre ?',
      previous: { intent: 'spending' },
    })
  })

  it('carries what the last understood answer was about', () => {
    expect(lastSubject(NONE)).toBeUndefined()
    const first = answered(NONE, 'Mes courses ?')
    const lost = answered(first, 'Bleu ?', { about: null })
    expect(lastSubject(lost)).toEqual({ intent: 'spending' })
  })

  it('sends a choice with the words already typed, and says the choice', () => {
    const choices = [{ intent: 'budget', label: 'Mon budget' }]
    const turns = answered(NONE, 'courses', { choices })
    const { instead, next } = pillsAfter(turns)
    expect(instead).toEqual([{ question: 'courses', choice: choices[0] }])
    expect(next).toEqual([])
    expect(saidBy(instead[0])).toBe('Mon budget')
    expect(saidBy({ question: 'Et hier ?' })).toBe('Et hier\u00a0?')
  })

  it('leaves the choices to the bubble when they are the answer', () => {
    const choices = [{ intent: 'budget', label: 'Mon budget' }]
    const turns = answered(NONE, 'courses', { shape: 'choices', choices })
    expect(pillsAfter(turns).instead).toEqual([])
    expect(choicesOf(turns[0], choices)).toHaveLength(1)
  })

  it('offers what to ask next only once answered', () => {
    const followUps = ['Et en novembre ?']
    const turns = answered(NONE, 'courses', { followUps })
    expect(pillsAfter(turns).next).toEqual([{ question: 'Et en novembre ?' }])
    expect(pillsAfter(ask(turns, { question: 'et octobre' })).next).toEqual([])
  })

  it('opens the operations the figure counts', () => {
    const none = { month: null, categoryId: null, accountId: null, q: null }
    expect(operationsOf(none)).toEqual({ month: 'all' })
    expect(
      operationsOf({ ...none, month: '2026-11', categoryId: 'c1' }),
    ).toEqual({ month: '2026-11', category: 'c1' })
    // « Combien on m’a remboursé »: a filter, no category (#1834).
    expect(operationsOf({ ...none, refund: true })).toEqual({
      month: 'all',
      kind: 'refund',
    })
    expect(operationsOf({ ...none, refund: false })).toEqual({ month: 'all' })
  })

  it('opens a review on its month or its year', () => {
    expect(periodSearch('2026-11')).toEqual({ month: '2026-11' })
    expect(periodSearch('2026')).toEqual({ year: '2026' })
    expect(periodSearch(null)).toBeUndefined()
  })

  it('names the months of a chart as each kind of chart means them', () => {
    const months = [
      { month: '2026-10', amountCents: null, partial: false },
      { month: '2026-11', amountCents: 5_750, partial: true },
    ]
    const labels = (shape: 'bars' | 'curve') =>
      chartMonths({ shape, months }, '2026-11').map(({ label }) => label)
    expect(labels('bars')).toEqual(['Octobre 2026', 'Novembre 2026'])
    expect(labels('curve')).toEqual(['Fin octobre 2026', 'Aujourd’hui'])
    expect(chartMonths({ shape: 'bars', months })[0].cents).toBeNull()
  })
})

describe('saidFigure', () => {
  const flat = (text: string | null) => text?.replace(/\s/g, ' ')

  it('draws the amount big, what it is under it', () => {
    const { big, inWords, under } = saidFigure({
      words: null,
      amountCents: 18_472,
      caption: 'dépensés en décembre',
    })
    expect([flat(big), inWords, under]).toEqual([
      '184,72 €',
      false,
      'dépensés en décembre',
    ])
  })

  it('draws the words big, their amount before what it is', () => {
    const figure = {
      words: '12 fois',
      amountCents: 18_472,
      caption: 'en décembre',
    }
    expect(saidFigure(figure)).toMatchObject({ big: '12 fois', inWords: true })
    expect(flat(saidFigure(figure).under)).toBe('184,72 € en décembre')
    expect(
      saidFigure({ words: 'Le 7 janvier', amountCents: null, caption: null })
        .under,
    ).toBeNull()
  })

  it('gives its place to the month touched', () => {
    const month = { month: '2026-10', cents: null, label: 'Octobre 2026' }
    expect(
      saidFigure(
        { words: '12 fois', amountCents: 1, caption: 'par mois' },
        month as Parameters<typeof saidFigure>[1],
      ),
    ).toEqual({ big: '–', inWords: false, under: 'Octobre 2026' })
  })
})

describe('how far the statements go', () => {
  it('is said once, over the first question it matters to', () => {
    const first = answered(NONE, 'Mon solde ?')
    expect(statementsLine(first)).toBeNull()
    const until = { knownUntil: '2026-12-19' }
    const second = answered(first, 'Mes courses ?', until)
    const line = {
      turnId: 1,
      words: 'Vos relevés vont jusqu’au 19 décembre',
    }
    expect(statementsLine(second, '2026')).toEqual(line)
    expect(
      statementsLine(answered(second, 'Et mes restos ?', until), '2026'),
    ).toEqual(line)
  })

  it('names the year when it is not this one', () => {
    const [turn] = answered(NONE, 'Mes courses ?', { knownUntil: '2025-03-01' })
    expect(statementsLine([turn], '2026')?.words).toBe(
      'Vos relevés vont jusqu’au 1er mars 2025',
    )
  })
})

describe('what is being prepared (#1675)', () => {
  const draft = { name: 'Japon' }

  it('goes with the next message, until it is saved', async () => {
    const turns = answered(NONE, 'une enveloppe Japon', { draft })
    expect(lastDraft(turns)).toBe(draft)
    const send = vi.fn(() => Promise.resolve(reply()))
    await converse({
      turns,
      asking: { question: '2 000 €' },
      tell: () => {},
      send,
    })
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ draft }))
    const saved = talk(turns, { type: 'saved', id: 0, page: '/envelopes/e1' })
    expect(saved[0].savedOn).toBe('/envelopes/e1')
    expect(lastDraft(saved)).toBeUndefined()
  })

  it('is left by another question, which leaves its key', () => {
    const turns = answered(NONE, 'une enveloppe Japon', { draft })
    const other = answered(turns, 'Mes courses ?')
    expect(lastDraft(other)).toBeUndefined()
    expect(isReplaced(other, other[0])).toBe(false)
  })

  it('has its key on the newest only once corrected', () => {
    const turns = answered(
      answered(NONE, 'une enveloppe Japon', { draft }),
      'plutôt 900',
      { draft },
    )
    expect(turns.map((turn) => isReplaced(turns, turn))).toEqual([true, false])
  })
})

describe('files given in the conversation (#1676)', () => {
  const files = [{ key: '1' }]

  it('takes the place of a question, and the next one follows it', () => {
    const first = talk(NONE, {
      type: 'ask',
      turn: givenTurn(NONE, files),
    })
    expect(first).toEqual([
      { id: 0, question: '', state: 'answered', reply: null, given: files },
    ])
    expect(isAsking(first)).toBe(false)
    expect(pillsAfter(first)).toEqual({ instead: [], next: [] })
    expect(ask(first, { question: 'Et en octobre ?' })).toHaveLength(2)
  })

  it('leaves the subject of the question before it', () => {
    const asked = answered(NONE, 'Mes courses')
    const turns = [...asked, givenTurn(asked, files)]
    expect(turns[1].id).toBe(1)
    expect(lastSubject(turns)).toEqual({ intent: 'spending' })
    expect(lastDraft(turns)).toBeUndefined()
  })
})
