import { describe, expect, it } from 'vitest'
import { readDayHeader } from '#/common/printed/printed-days'
import { readImageText } from './capture-image'
import { IMAGE_PAYMENTS_MAX } from './capture-screen'

/**
 * The text iOS reads from a screenshot of a bank app or a photo of a
 * receipt (#1020). Synthetic texts only, laid out like the phone reads
 * them: one line per piece of text, top to bottom.
 */

// A Friday.
const TODAY = '2026-12-18'

describe('readDayHeader', () => {
  it.each([
    ["Aujourd'hui", TODAY],
    ['Aujourd’hui', TODAY],
    ['Hier', '2026-12-17'],
    ['Mardi', '2026-12-15'],
    ['Vendredi', TODAY],
    ['Mardi 15 décembre', '2026-12-15'],
    ['15 déc. 2026', '2026-12-15'],
    ['1er décembre', '2026-12-01'],
    ['30 novembre', '2026-11-30'],
    // No year: the latest such day, so last year's.
    ['24 décembre', '2025-12-24'],
    ['15/12', '2026-12-15'],
    ['15/12/26', '2026-12-15'],
    ['15.12.2026', '2026-12-15'],
  ])('reads « %s »', (line, day) => {
    expect(readDayHeader(line, TODAY)).toBe(day)
  })

  it('tells a day that cannot be one from a line that is no day', () => {
    expect(readDayHeader('31/02/2026', TODAY)).toBeUndefined()
    expect(readDayHeader('20/12/2026', TODAY)).toBeUndefined()
    expect(readDayHeader('Carrefour City', TODAY)).toBeNull()
    expect(readDayHeader('12 euros', TODAY)).toBeNull()
  })
})

describe('readImageText: a bank app screen', () => {
  it('reads several days, a label above or beside its amount, and leaves the app out', () => {
    const text = [
      '09:41',
      'Compte courant',
      'Solde',
      '1 234,56 €',
      "Aujourd'hui",
      'CARREFOUR CITY',
      '-23,45 €',
      'Paiement par carte',
      'BOULANGERIE DU COIN -4,20 €',
      'Hier',
      'VIR SALAIRE EXEMPLE SA',
      '+1 850,00 €',
      'Mardi 15 décembre',
      'SNCF CONNECT',
      '-45,00 €',
    ].join('\n')
    expect(readImageText(text, 'screenshot', TODAY)).toEqual({
      source: 'screenshot',
      payments: [
        {
          day: TODAY,
          amount: '23,45',
          currency: 'EUR',
          merchant: 'CARREFOUR CITY',
        },
        {
          day: TODAY,
          amount: '4,20',
          currency: 'EUR',
          merchant: 'BOULANGERIE DU COIN',
        },
        {
          day: '2026-12-17',
          amount: '-1 850,00',
          currency: 'EUR',
          merchant: 'VIR SALAIRE EXEMPLE SA',
        },
        {
          day: '2026-12-15',
          amount: '45,00',
          currency: 'EUR',
          merchant: 'SNCF CONNECT',
        },
      ],
      unreadable: [],
    })
  })

  it('keeps two identical payments of the same day', () => {
    const text = [
      'Hier',
      'CAFE DE LA GARE',
      '-2,10 €',
      'CAFE DE LA GARE',
      '-2,10 €',
    ].join('\n')
    const { payments } = readImageText(text, 'screenshot', TODAY)
    expect(payments).toHaveLength(2)
    expect(payments[0]).toEqual(payments[1])
  })

  it('pairs a screen read column by column, in order', () => {
    const text = [
      'Hier',
      'PHARMACIE CENTRALE',
      'LIBRAIRIE EXEMPLE',
      '-12,90 €',
      '-8,00 €',
    ].join('\n')
    expect(readImageText(text, 'screenshot', TODAY).payments).toEqual([
      {
        day: '2026-12-17',
        amount: '12,90',
        currency: 'EUR',
        merchant: 'PHARMACIE CENTRALE',
      },
      {
        day: '2026-12-17',
        amount: '8,00',
        currency: 'EUR',
        merchant: 'LIBRAIRIE EXEMPLE',
      },
    ])
  })

  it('reads amounts without sign as paid when the screen shows no minus', () => {
    const text = [
      'Hier',
      'MARCHE BIO',
      '17,30 €',
      'REMBOURSEMENT EXEMPLE',
      '+ 9,99 €',
    ].join('\n')
    expect(
      readImageText(text, 'screenshot', TODAY).payments.map((p) => p.amount),
    ).toEqual(['17,30', '-9,99'])
  })

  it('reads a day written before each label (« 15/12 LABEL »)', () => {
    const text = [
      'Opérations',
      '15/12 GARAGE EXEMPLE -60,00',
      '16/12 PRIMEUR -3,50',
    ].join('\n')
    expect(readImageText(text, 'screenshot', TODAY).payments).toEqual([
      {
        day: '2026-12-15',
        amount: '60,00',
        currency: 'EUR',
        merchant: 'GARAGE EXEMPLE',
      },
      {
        day: '2026-12-16',
        amount: '3,50',
        currency: 'EUR',
        merchant: 'PRIMEUR',
      },
    ])
  })

  it('lists what it could not read instead of guessing', () => {
    const text = [
      'Hier',
      '-7,00 €',
      '31/02/2026',
      'PRESSING',
      'CORDONNERIE',
      '-9,00 €',
      '-11,00 €',
      '-13,00 €',
    ].join('\n')
    const reading = readImageText(text, 'screenshot', TODAY)
    expect(reading.payments).toEqual([])
    expect(reading.unreadable).toEqual([
      '31/02/2026',
      'PRESSING',
      'CORDONNERIE',
      '-7,00 €',
      '-9,00 €',
      '-11,00 €',
      '-13,00 €',
    ])
  })

  it('gives nothing for unreadable text', () => {
    expect(readImageText('Bx 7,00\n@@@\n12', 'screenshot', TODAY)).toEqual({
      source: 'screenshot',
      payments: [],
      unreadable: [],
    })
  })

  it(`stops at ${IMAGE_PAYMENTS_MAX} payments and lists the rest`, () => {
    const text = [
      'Hier',
      ...Array.from(
        { length: IMAGE_PAYMENTS_MAX + 2 },
        (_, i) => `MAGASIN ${'X'.repeat(i + 1)} -1,00 €`,
      ),
    ].join('\n')
    const reading = readImageText(text, 'screenshot', TODAY)
    expect(reading.payments).toHaveLength(IMAGE_PAYMENTS_MAX)
    expect(reading.unreadable).toHaveLength(2)
  })
})

describe('readImageText: a receipt', () => {
  it('reads the merchant from the top, the total and the day', () => {
    const text = [
      'BIENVENUE',
      'EPICERIE EXEMPLE',
      '12 rue des Lilas 75000 Paris',
      'Tél 01 00 00 00 00',
      'PAIN 1,20',
      'LAIT 0,95',
      'SOUS-TOTAL 2,15',
      'TOTAL TTC 2 ARTICLES 2,15 €',
      'TVA 5,5 % 0,11',
      'Le 16/12/2026 à 18:04',
    ].join('\n')
    expect(readImageText(text, 'screenshot', TODAY)).toEqual({
      source: 'photo',
      payments: [
        {
          day: '2026-12-16',
          amount: '2,15',
          currency: 'EUR',
          merchant: 'EPICERIE EXEMPLE',
        },
      ],
      unreadable: [],
    })
  })

  it('takes « À payer » over the other amounts, and the line under it', () => {
    const text = [
      'RESTAURANT EXEMPLE',
      'MENU 18,00',
      'CAFE 2,50',
      'TOTAL 20,50',
      'REMISE -2,00',
      'NET A PAYER',
      '18,50 EUR',
      'CB 18,50',
    ].join('\n')
    expect(readImageText(text, 'photo', TODAY).payments).toEqual([
      {
        day: TODAY,
        amount: '18,50',
        currency: 'EUR',
        merchant: 'RESTAURANT EXEMPLE',
      },
    ])
  })

  it('keeps a total in another currency as printed', () => {
    const text = ['CORNER SHOP', 'TOTAL $12.40', 'VISA'].join('\n')
    expect(readImageText(text, 'photo', TODAY).payments).toEqual([
      { day: TODAY, amount: '12.40', currency: 'USD', merchant: 'CORNER SHOP' },
    ])
  })

  it('never guesses the total of a receipt of several amounts', () => {
    const text = [
      'FROMAGERIE EXEMPLE',
      'COMTE 8,40',
      'BRIE 5,10',
      'Merci',
    ].join('\n')
    expect(readImageText(text, 'photo', TODAY)).toEqual({
      source: 'photo',
      payments: [],
      unreadable: ['Total introuvable sur le ticket'],
    })
  })
})
