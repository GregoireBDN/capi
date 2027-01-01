import { describe, expect, it } from 'vitest'
import { readAmount, readAmounts } from './amount'

describe('readAmount', () => {
  it.each([
    ['ajoute un resto à 42,50 €', 4250],
    ['ajoute un café à 2€80', 280],
    ['12 euros 50 de boulangerie', 1250],
    ['mets 1 234,56 € de côté', 123456],
    ['mets 1.234,56 € de côté', 123456],
    ['ajoute 0,07 €', 7],
    ['ajoute 12.5 euros', 1250],
    ['12 balles de parking', 1200],
    ['mets 2k sur le livret', 200000],
    ['cent vingt euros de courses', 12000],
    ['deux cent cinquante euros pour les vacances', 25000],
    ['quatre-vingt-douze euros', 9200],
    ['mille deux cents euros', 120000],
    ['douze euros cinquante au marché', 1250],
    ['ajoute un resto à 42,50', 4250],
    ['courses 38 hier', 3800],
    ['ajoute 20 euros le 12 novembre', 2000],
  ])('reads « %s »', (question, cents) => {
    expect(readAmount(question)).toBe(cents)
  })

  it.each([
    'combien j’ai dépensé en 2025',
    'mes dépenses du 12 novembre',
    'mes courses sur 6 mois',
    'les 3 derniers mois',
    'j’ai fait 45 km',
    'top 5 de mes dépenses',
    'dépenses du 12/11/2026',
    'combien il me reste ce mois-ci',
    'partage en 3 parts',
  ])('reads none in « %s »', (question) => {
    expect(readAmount(question)).toBeNull()
  })

  it('refuses a figure too long to be an amount', () => {
    expect(readAmount('mon numéro 123456789012 €')).toBeNull()
  })

  // Dictation writes short numbers in words.
  it.each([
    ['plus de cinquante euros en novembre', { min: 5000 }],
    ['moins de dix euros', { max: 1000 }],
    ['entre vingt et cinquante euros', { min: 2000, max: 5000 }],
    ['entre vingt et un et cent euros', { min: 2100, max: 10000 }],
    ['cinquante euros cinq', { amount: 5005 }],
  ])('reads « %s » said aloud', (question, said) => {
    expect(readAmounts(question)).toMatchObject({
      amount: null,
      min: null,
      max: null,
      ...said,
    })
  })

  it('leaves the sentence without the amount said', () => {
    expect(readAmounts('mes courses de plus de cinquante euros').rest).toMatch(
      /^mes courses de plus de\s*$/,
    )
  })
})
