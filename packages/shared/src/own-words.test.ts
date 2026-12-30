import { describe, expect, it } from 'vitest'
import { namedBy, namedIn, nameableGroups, wordMeans } from './own-words'

const thing = (kind: string, name: string) => ({ kind, id: `${kind}-1`, name })

const THINGS = [
  thing('page', 'Budget'),
  thing('operation', 'Salle'),
  thing('account', 'Compte courant'),
  thing('category', 'Loisirs'),
  thing('subscription', 'Basic-Fit'),
  thing('person', 'Camille'),
  thing('shop', 'basic-fit '),
  thing('shop', 'Salle de sport'),
]
const names = (typed: string, things = THINGS) =>
  nameableGroups(things, typed).map(({ label, items }) => [
    label,
    ...items.map(({ name }) => name),
  ])

describe('nameableGroups', () => {
  it('lists what a word can name, a shop subscribed to once', () => {
    expect(names('')).toEqual([
      ['Magasins et abonnements', 'Basic-Fit', 'Salle de sport'],
      ['Catégories', 'Loisirs'],
      ['Personnes', 'Camille'],
      ['Comptes', 'Compte courant'],
    ])
  })

  it('keeps what matches once something is typed', () => {
    expect(names('salle')).toEqual([
      ['Magasins et abonnements', 'Salle de sport'],
    ])
    expect(names('zzz')).toEqual([])
  })

  it('shows a few of each: the field finds the others', () => {
    const many = Array.from({ length: 9 }, (_, at) => ({
      kind: 'shop',
      id: `${at}`,
      name: `Magasin ${at}`,
    }))
    expect(names('', many)[0]).toHaveLength(6)
    expect(names('magasin 8', many)).toEqual([
      ['Magasins et abonnements', 'Magasin 8'],
    ])
  })
})

describe('namedBy', () => {
  it('sends a shop and a subscription by their name, the rest by their id', () => {
    expect(namedBy(thing('subscription', 'Basic-Fit'))).toEqual({
      kind: 'shop',
      id: 'Basic-Fit',
    })
    expect(namedBy(thing('person', 'Camille'))).toEqual({
      kind: 'person',
      id: 'person-1',
    })
  })

  it('finds back what a word was taught', () => {
    expect(namedIn(THINGS, { kind: 'shop', thing: 'Basic-Fit' })?.kind).toBe(
      'subscription',
    )
    expect(namedIn(THINGS, { kind: 'account', thing: 'gone' })).toBeUndefined()
  })
})

describe('wordMeans', () => {
  it('says when what it names is put away', () => {
    expect(wordMeans({ name: 'Loisirs', archived: false })).toBe('Loisirs')
    expect(wordMeans({ name: 'Loisirs', archived: true })).toBe(
      'Loisirs, dans les archives',
    )
  })
})
