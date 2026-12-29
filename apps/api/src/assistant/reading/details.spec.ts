import { describe, expect, it } from 'vitest'
import { readDetails, type KnownNames } from './details'

const KNOWN: KnownNames = {
  categories: [
    { id: 'c1', name: 'Restaurants & cafés', slug: 'restaurants_cafes' },
    { id: 'c2', name: 'Courses', slug: 'groceries' },
    { id: 'c3', name: 'Transport', slug: 'transport' },
    { id: 'c4', name: 'Bricolage', slug: null },
  ],
  accounts: [
    { id: 'a1', name: 'Compte courant' },
    { id: 'a2', name: 'Livret A' },
    { id: 'a3', name: 'Livret Bleu' },
  ],
  people: [
    { id: 'p1', name: 'Léa' },
    { id: 'p2', name: 'Camille Martin' },
  ],
  envelopes: [{ id: 'e1', name: 'Vacances en Italie' }],
}
const read = (question: string) => readDetails(question, KNOWN, '2026-12-29')

describe('readDetails', () => {
  it('reads an entry said in one breath', () => {
    expect(read('ajoute un resto à 42,50 € hier avec Léa')).toMatchObject({
      amount: 4250,
      period: { from: '2026-12-28', to: '2026-12-28' },
      categoryId: 'c1',
      personId: 'p1',
      chart: false,
    })
  })

  it.each([
    ['combien en restos', 'c1'],
    ['mes dépenses en restaurent', 'c1'],
    ['le supermarché ce mois-ci', 'c2'],
    ['combien de parking', 'c3'],
    ['le bricolage en novembre', 'c4'],
    ['combien j’ai dépensé', null],
  ])('finds the category of « %s »', (question, categoryId) => {
    expect(read(question).categoryId).toBe(categoryId)
  })

  it('finds an account, an envelope, a person by a part of the name', () => {
    expect(read('solde du livret bleu').accountId).toBe('a3')
    expect(read('mets 50 € dans l’enveloppe Italie').envelopeId).toBe('e1')
    expect(read('camille m’a remboursé').personId).toBe('p2')
  })

  it('chooses none of two names said as well as each other', () => {
    expect(read('combien sur mon livret').accountId).toBeNull()
  })

  it('sees a graph asked for', () => {
    expect(read('montre mes courses en graphique').chart).toBe(true)
    expect(read('la courbe de mon épargne').chart).toBe(true)
  })
})
