import { describe, expect, it } from 'vitest'
import { takeDue, takeStart } from './due'
import { isTrip, lookOf, readEnvelopeName } from './envelope-name'
import { isOnlyFiller, Said, takeAmount } from './said'

const TODAY = '2026-11-21'

describe('the amount said', () => {
  it.each([
    ['mets 350 €', 35_000, false],
    ['42,50 €', 4_250, false],
    ['1 234,56 €', 123_456, false],
    ['de 2 000 euros', 200_000, false],
    ['2k', 200_000, false],
    ['2000', 200_000, false],
    ['deux mille euros', 200_000, false],
    ['deux mille', 200_000, false],
    ['200 € par mois', 20_000, true],
    ['1200 € par an', 10_000, true],
    ['50 € par semaine', null, false],
    ['0 €', null, false],
    ['-50 €', 5_000, false],
    ['99999999999 €', null, false],
    ['je ne sais pas', null, false],
  ])('%s', (text, cents, isMonthly) => {
    const amount = takeAmount(Said.of(text), true)
    expect([amount.cents, amount.isMonthly]).toEqual([cents, isMonthly])
  })

  it.each([
    ['Crée une enveloppe iPhone 17', null],
    ['Crée une enveloppe iPhone 17 de 900 €', 90_000],
    ['Crée une enveloppe Lisbonne de 800', 80_000],
  ])('is not a number of the name: %s', (text, cents) => {
    expect(takeAmount(Said.of(text), false).cents).toBe(cents)
  })
})

describe('the day to come', () => {
  it.each([
    ['pour juin', '2027-06-30'],
    ['d’ici novembre', '2026-11-30'],
    ['en mars 2028', '2028-03-31'],
    ['le 15 mars', '2027-03-15'],
    ['avant le 1er décembre', '2026-12-01'],
    ['15/03/2027', '2027-03-15'],
    ['cet été', '2027-08-31'],
    ['pour l’été prochain', '2027-08-31'],
    ['cet hiver', '2027-02-28'],
    ['dans six mois', '2027-05-21'],
    ['dans un an', '2027-11-21'],
    ['dans 3 semaines', '2026-12-12'],
    ['le mois prochain', '2026-12-31'],
    ['l’année prochaine', '2027-12-31'],
    ['à la fin de l’année', '2026-12-31'],
    ['en 2028', '2028-12-31'],
    ['à Noël', '2026-12-01'],
  ])('%s', (text, date) => {
    const due = takeDue(Said.of(text), TODAY, true)
    expect(due?.date).toBe(date)
    expect(isOnlyFiller(due!.rest)).toBe(true)
  })

  it('is none when it is said that there is none', () => {
    expect(takeDue(Said.of('Pas de date'), TODAY, true)?.date).toBeNull()
    expect(takeDue(Said.of('je ne sais pas'), TODAY, true)?.date).toBeNull()
    expect(takeDue(Said.of('je ne sais pas'), TODAY)).toBeNull()
  })

  it('is never a day passed, nor one that does not exist', () => {
    expect(takeDue(Said.of('le 3 mars 2026'), TODAY, true)).toBeNull()
    expect(takeDue(Said.of('le 31 février'), TODAY, true)?.date).not.toBe(
      '2027-02-31',
    )
  })

  it.each([
    ['dès mars', '2027-03'],
    ['à partir du mois prochain', '2026-12'],
    ['ce mois-ci', '2026-11'],
    ['pour les courses', undefined],
  ])('a budget starts: %s', (text, month) => {
    expect(takeStart(Said.of(text), TODAY)?.month).toBe(month)
  })
})

describe('the name of an envelope', () => {
  const nameOf = (text: string) => {
    const due = takeDue(Said.of(text), TODAY)
    return readEnvelopeName(takeAmount(due?.rest ?? Said.of(text), false).rest)
  }

  it.each([
    ['crée une enveloppe Lisbonne de 800 € pour juin', 'Lisbonne'],
    ['Crée une enveloppe pour l’anniversaire de Léa', 'Anniversaire de Léa'],
    ['crée une enveloppe', null],
    ['Crée-moi une enveloppe de 800 €', null],
    ['ouvre une cagnotte « Mariage » avec 5 000 €', 'Mariage'],
    ['je veux partir au Japon l’été prochain avec 2000 euros', 'Japon'],
    ['Crée une enveloppe iPhone 17 de 900 €', 'IPhone 17'],
    ['je voudrais économiser 600 € pour un vélo', 'Vélo'],
    ['Pour Étretat, crée une enveloppe de 300 €', 'Étretat'],
    ['un budget de 800 € pour Lisbonne', 'Lisbonne'],
    ['crée une enveloppe Noël de 300 €', 'Noël'],
  ])('%s', (text, name) => {
    expect(nameOf(text)).toBe(name)
  })

  it.each(['!', '.', '. ', '-', '…'])(
    'reads a name followed by many « %s »',
    (sign) => {
      const signs = sign.repeat(28).slice(0, 28)
      const start = performance.now()
      const name = nameOf(`Crée une enveloppe pour le Japon${signs}x`)
      expect(performance.now() - start).toBeLessThan(500)
      expect(name).toMatch(/^Japon/)
    },
  )

  it('gives its icon and its categories', () => {
    const travel = {
      id: 'c1',
      name: 'Voyages',
      slug: 'travel',
      kind: 'expense',
    } as const
    expect(lookOf('Tokyo', { categories: [travel] })).toMatchObject({
      icon: 'plane',
      categoryIds: ['c1'],
    })
    expect(lookOf('Truc', { categories: [travel] })).toMatchObject({
      icon: 'piggy-bank',
      categoryIds: [],
    })
    expect(isTrip('Lisbonne')).toBe(true)
    expect(isTrip('Courses')).toBe(false)
  })
})
