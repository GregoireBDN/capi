import { describe, expect, it } from 'vitest'
import {
  foldSearchText,
  monthlyWords,
  owedWords,
  searchEverything,
  searchRank,
} from './search-everything'
import type { SearchItem } from './search-everything'

const ITEMS: SearchItem[] = [
  { kind: 'category', id: 'sante', name: 'Santé' },
  { kind: 'person', id: 'sam', name: 'Sam' },
  { kind: 'subscription', id: 'gym', name: 'Salle de sport' },
  { kind: 'page', id: 'salary', name: 'Salaire' },
  { kind: 'page', id: 'budget', name: 'Budget' },
  {
    kind: 'page',
    id: 'modules',
    name: 'Modules',
    also: ['Réglages', 'Activer une page'],
  },
  { kind: 'account', id: 'livret', name: 'Livret A' },
  { kind: 'envelope', id: 'trip', name: 'Vacances d’été' },
  { kind: 'person', id: 'elodie', name: 'Élodie Martin' },
]

const names = (typed: string) =>
  searchEverything(ITEMS, typed).map((group) => [
    group.label,
    ...group.items.map((item) => item.name),
  ])

describe('foldSearchText', () => {
  it('drops accents, case and punctuation', () => {
    expect(foldSearchText('  Vacances d’Été ! ')).toBe('vacances d ete')
  })
})

describe('searchEverything', () => {
  it('lists nothing when nothing is typed', () => {
    expect(searchEverything(ITEMS, '')).toEqual([])
    expect(searchEverything(ITEMS, '  ')).toEqual([])
  })

  it('groups the matches by kind, pages first', () => {
    expect(names('sa')).toEqual([
      ['Pages', 'Salaire'],
      ['Abonnements', 'Salle de sport'],
      ['Personnes', 'Sam'],
      ['Catégories', 'Santé'],
    ])
  })

  it('ignores accents and case, both ways', () => {
    expect(names('ELO')).toEqual([['Personnes', 'Élodie Martin']])
    expect(names('santé')).toEqual([['Catégories', 'Santé']])
    expect(names('ete')).toEqual([['Enveloppes', 'Vacances d’été']])
  })

  it('matches the beginning of any word, and every typed word', () => {
    expect(names('spo')).toEqual([['Abonnements', 'Salle de sport']])
    expect(names('mar elo')).toEqual([['Personnes', 'Élodie Martin']])
    expect(names('elo dupont')).toEqual([])
  })

  it('looks inside a word only from three letters', () => {
    expect(names('dg')).toEqual([])
    expect(names('udg')).toEqual([['Pages', 'Budget']])
  })

  it('finds a page by its other words, after the names', () => {
    expect(names('regl')).toEqual([['Pages', 'Modules']])
    const pages: SearchItem[] = [
      { kind: 'page', id: 'a', name: 'Notifications', also: ['Réglages'] },
      { kind: 'page', id: 'b', name: 'Réglages' },
    ]
    expect(
      searchEverything(pages, 'reg')[0]?.items.map((item) => item.id),
    ).toEqual(['b', 'a'])
  })

  it('orders a group by match, then by name', () => {
    const people: SearchItem[] = [
      { kind: 'person', id: '1', name: 'Rosa Marin' },
      { kind: 'person', id: '2', name: 'Marie' },
      { kind: 'person', id: '3', name: 'Marc' },
      { kind: 'person', id: '4', name: 'Omar' },
    ]
    expect(
      searchEverything(people, 'mar')[0]?.items.map((item) => item.name),
    ).toEqual(['Marc', 'Marie', 'Rosa Marin', 'Omar'])
  })

  it('keeps the pages in the order of their list on a tie', () => {
    const pages: SearchItem[] = [
      { kind: 'page', id: 'salary', name: 'Salaire' },
      { kind: 'page', id: 'capture', name: 'Saisie automatique' },
    ]
    expect(
      searchEverything(pages, 'sa')[0]?.items.map((item) => item.id),
    ).toEqual(['salary', 'capture'])
  })

  it('keeps a group short', () => {
    const many: SearchItem[] = Array.from({ length: 9 }, (_, index) => ({
      kind: 'account',
      id: String(index),
      name: `Compte ${index}`,
    }))
    expect(searchEverything(many, 'compte')[0]?.items).toHaveLength(5)
    expect(searchEverything(many, 'compte', 2)[0]?.items).toHaveLength(2)
  })
})

describe('searchRank', () => {
  it('says when an item does not match', () => {
    expect(searchRank(ITEMS[0], 'zzz')).toBeNull()
    expect(searchRank(ITEMS[0], '')).toBeNull()
  })
})

describe('the words at the end of a row', () => {
  const format = (cents: number) => `${cents / 100} €`

  it('say who owes whom, or nothing once settled', () => {
    expect(owedWords(1000, 0, format)).toBe('vous doit 10 €')
    expect(owedWords(0, 500, format)).toBe('vous devez 5 €')
    expect(owedWords(0, 0, format)).toBeUndefined()
  })

  it('say a debit by month, without its sign', () => {
    expect(monthlyWords(-2990, format)).toBe('29.9 € par mois')
  })
})
