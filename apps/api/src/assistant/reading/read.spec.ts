import { describe, expect, it } from 'vitest'
import { EXAM_DAY, EXAM_NAMES } from '../exam/names'
import { readQuestion, type Subject } from './read'

const read = (question: string, previous?: Subject) =>
  readQuestion(question, { known: EXAM_NAMES, today: EXAM_DAY, previous })

/** A conversation: each question goes on from the one before. */
function talk(...questions: readonly string[]) {
  let previous: Subject | undefined
  return questions.map((question) => {
    const { intent, details } = read(question, previous)
    previous = intent ? { ...details, intent } : undefined
    return { intent, ...details }
  })
}

describe('readQuestion', () => {
  // The owner's own conversation, 2026-12-29: both answers were the total of
  // every account.
  it('keeps the account called by its nickname, over the months too', () => {
    const [first, then] = talk(
      'combien j’ai depenser avce ma carte resto',
      'Et sur 6 mois ?',
    )
    expect(first).toMatchObject({
      intent: 'spending',
      accountId: 'Titres-restaurant',
      categoryId: null,
      sought: null,
    })
    expect(then).toMatchObject({
      intent: 'spending',
      accountId: 'Titres-restaurant',
      period: { from: '2026-07-01', to: '2026-12-29' },
    })
  })

  it('mends the typos, and leaves the names of the user alone', () => {
    expect(read('conbien g depensé chez carfour').details.sought).toBe(
      'Carrefour',
    )
    expect(read('mes dépenses en restaurent').details.categoryId).toBe(
      'restaurants_cafes',
    )
  })

  it('looks for a shop it has never seen, never for a word of the question', () => {
    expect(read('combien j’ai dépensé chez Biocoop').details.sought).toBe(
      'Biocoop',
    )
    expect(read('combien j’ai mangé dehors').details.sought).toBeNull()
  })

  it('chooses none of two accounts said as well as each other: it takes both', () => {
    expect(read('combien sur mes livrets').details).toMatchObject({
      accountId: null,
      accountType: 'savings',
    })
  })

  it('drops what was asked of the figure when a new thing is asked', () => {
    const [, often, latest] = talk(
      'mes restos en novembre',
      'combien de fois ?',
      'et par mois ?',
    )
    expect(often).toMatchObject({
      categoryId: 'restaurants_cafes',
      measure: 'count',
      period: { from: '2026-11-01' },
    })
    expect(latest).toMatchObject({
      categoryId: 'restaurants_cafes',
      per: 'month',
      period: null,
    })
  })

  it('answers the choice tapped, with what the words say', () => {
    expect(
      readQuestion('les courses', {
        known: EXAM_NAMES,
        today: EXAM_DAY,
        chosen: 'budget',
      }),
    ).toMatchObject({
      intent: 'budget',
      confidence: 'sure',
      details: { categoryId: 'groceries' },
    })
  })

  it('is lost rather than wrong on what Capi does not know', () => {
    expect(read('c’est quoi la capitale du Pérou').intent).toBeNull()
  })
})
