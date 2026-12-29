import { describe, expect, it } from 'vitest'
import { coveredText, namesIn } from './covered-text'
import { HIDDEN_AMOUNT as X } from './discreet'

/** What a tester's picture may show (#1686): synthetic answers only. */

const ANSWERS = [
  {
    items: [
      {
        id: '1',
        rawLabel: 'CB EPICERIE FICTIVE 1234 LYON',
        merchant: 'Épicerie fictive',
        amountCents: -4250,
        kind: 'expense',
        category: { slug: 'courses', name: 'Courses' },
        categoryName: 'Courses',
        contactName: 'Camille',
      },
    ],
  },
  [{ name: 'Livret imaginaire', institution: 'Banque fictive' }],
  { month: '2026-12', note: 'Cadeau pour Zoé', name: 'Budget' },
  { newKey: 'Deux sorties par semaine', source: 'budget_manual' },
]
const names = namesIn(ANSWERS)
const shown = (text: string) => coveredText(text, names)

describe('coveredText', () => {
  it.each([
    ['42,50 €'],
    ['-1 234,56 €'],
    ['+12'],
    ['1\u202f234\u00a0€'],
    ['1,2 k€'],
    ['0,00012345'],
    ['2026'],
    ['7'],
    ['deux mille neuf cent quatre-vingt-cinq euros'],
    ['un euro'],
    ['zéro euro et dix centimes'],
  ])('covers the figure %s', (text) => {
    expect(shown(text)).toBe(X)
  })

  it('covers a figure cut into pieces', () => {
    expect(['1 234', ',56', ' €'].map(shown).join('')).not.toMatch(/\d/)
  })

  it.each([
    ['29 déc.'],
    ['1er janvier 2027'],
    ['du 1–19 nov.'],
    ['Décembre 2026'],
    ['29/12/2026'],
    ['à 14:05'],
    ['72 %'],
    ['12,5\u202f%'],
    ['il y a 3 jours'],
    ['12 opérations'],
  ])('shows %s', (text) => {
    expect(shown(text)).toBe(text)
  })

  it('covers the figure of a sentence, not its words', () => {
    expect(shown('Reste 120 € sur 300 €')).toBe(`Reste ${X} sur ${X}`)
    expect(shown('Au 29 déc., 120 €')).toBe(`Au 29 déc., ${X}`)
    expect(shown('29 déc. 45')).toBe(`29 déc. ${X}`)
  })

  it.each([
    ['Épicerie fictive'],
    ['EPICERIE FICTIVE'],
    ['Epicerie'],
    ['Camille vous doit 12 €'],
    ['Livret imaginaire · Banque fictive'],
    ['Cadeau pour Zoé'],
    ['Deux sorties par semaine'],
    ['CF'],
    ['É'],
  ])('covers the name in « %s »', (text) => {
    expect(shown(text)).toBe(X)
  })

  it.each([
    ['Courses'],
    ['Budget'],
    ['Enregistrer'],
    ['Mes comptes'],
    ['Montant en euros'],
    [''],
  ])('shows Capi’s own « %s »', (text) => {
    expect(shown(text)).toBe(text)
  })
})

describe('namesIn', () => {
  it('reads nested answers once, cycles included', () => {
    const loop: Record<string, unknown> = { name: 'Boucle fictive' }
    loop.self = loop
    expect(namesIn([loop, null, 'texte', 3]).names).toEqual(['boucle fictive'])
  })
})
