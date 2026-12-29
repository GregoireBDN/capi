import { describe, expect, it } from 'vitest'
import { EXAM_DAY, EXAM_NAMES } from './exam/names'
import { readAgain } from './read-again'
import { readQuestion } from './reading/read'

/** What a question says, and what can be tapped in its place. */
function read(question: string) {
  const heard = readQuestion(question, { known: EXAM_NAMES, today: EXAM_DAY })
  const { account, period, unused } = readAgain(heard.said, {
    intent: heard.intent!,
    details: heard.details,
    known: EXAM_NAMES,
    today: EXAM_DAY,
  })
  const namesOf = (one: { others: { name: string }[] } | null) =>
    one?.others.map(({ name }) => name)
  return {
    account: account?.said,
    accounts: namesOf(account),
    period: period?.said,
    periods: namesOf(period),
    unused,
    words: [...(account?.others ?? []), ...(period?.others ?? [])].map(
      ({ words }) => words,
    ),
  }
}

describe('readAgain', () => {
  it('offers the other accounts with operations, and the other months', () => {
    expect(
      read('combien j’ai dépensé en ligne avec ma carte resto en novembre'),
    ).toEqual({
      account: 'ma carte resto',
      accounts: [
        'Compte courant',
        'Livret A',
        'LDDS',
        'Carte cadeau Noël',
        'Tous mes comptes',
      ],
      period: 'en novembre',
      periods: [
        'Décembre',
        'Octobre',
        'Septembre',
        'Août',
        'Juillet',
        'Cette année',
      ],
      unused: ['en ligne'],
      words: [
        'Compte courant',
        'Livret A',
        'LDDS',
        'Carte cadeau Noël',
        'tous mes comptes',
        'en décembre',
        'en octobre',
        'en septembre',
        'en août',
        'en juillet',
        'cette année',
      ],
    })
  })

  it('offers what the request can be asked of', () => {
    expect(read('combien vaut mon pea').accounts).toEqual([
      'Compte-titres',
      'Assurance vie',
      'PEE Acme',
      'Tous mes placements',
    ])
    expect(read('combien j’ai sur mon ledger').accounts).toEqual([
      'Binance',
      'Toutes mes cryptos',
    ])
    expect(read('mon budget en octobre').periods).toEqual([
      'Décembre',
      'Novembre',
      'Septembre',
      'Août',
      'Juillet',
    ])
    expect(read('le bilan de l’année dernière').periods).toEqual([
      'Cette année',
      '2024',
    ])
  })

  it('leaves out a month apart, never one that follows', () => {
    expect(read('mes dépenses de mars et octobre').unused).toEqual(['octobre'])
    expect(read('mes dépenses d’octobre et novembre').unused).toEqual([])
  })

  it('says nothing of a question that says it all', () => {
    expect(read('mes dépenses')).toMatchObject({
      account: undefined,
      period: undefined,
      unused: [],
    })
  })
})
