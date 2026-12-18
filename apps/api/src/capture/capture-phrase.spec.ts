import { describe, expect, it } from 'vitest'
import { readPhrase, readWalletText } from './capture-phrase'

/* Synthetic phrases only. */

describe('readPhrase (Siri, typed)', () => {
  it.each([
    ['8 € café', '8', 'EUR', 'Café'],
    ['café 8', '8', 'EUR', 'Café'],
    ['12,5 boulangerie', '12,5', 'EUR', 'Boulangerie'],
    ['23,50 boulangerie', '23,50', 'EUR', 'Boulangerie'],
    ['8€ café', '8', 'EUR', 'Café'],
    ['8 euros café', '8', 'EUR', 'Café'],
    ['8 € 50 au café', '8,50', 'EUR', 'Café'],
    ['3.20 kiosque', '3.20', 'EUR', 'Kiosque'],
    ['chez Paul 4,10 €', '4,10', 'EUR', 'Paul'],
    ['2 cafés 5 €', '5', 'EUR', '2 cafés'],
    ['12 dollars taxi', '12', 'USD', 'Taxi'],
    ['$7.5 coffee', '7.5', 'USD', 'Coffee'],
    ['-8 € remboursement', '-8', 'EUR', 'Remboursement'],
    ['1 234,56 vélo', '1 234,56', 'EUR', 'Vélo'],
  ])('« %s » → %s %s, %s', (text, amount, currency, merchant) => {
    expect(readPhrase(text)).toEqual({ amount, currency, merchant, card: null })
  })

  it('reads spaces of every kind', () => {
    expect(readPhrase('8\u00a0€\u202fcafé ')).toMatchObject({
      amount: '8',
      merchant: 'Café',
    })
  })

  it.each([[''], ['café'], ['8 €'], ['  '], ['un café']])(
    '« %s » → nothing to note',
    (text) => {
      expect(readPhrase(text)).toBeNull()
    },
  )
})

describe('readWalletText (Apple Pay automation)', () => {
  it('reads the amount, the merchant and the card, one per line', () => {
    expect(readWalletText('12,40 €\nBoulangerie Martin\nVisa Premier')).toEqual(
      {
        amount: '12,40',
        currency: 'EUR',
        merchant: 'Boulangerie Martin',
        card: 'Visa Premier',
      },
    )
  })

  it('reads an English amount and another currency', () => {
    expect(readWalletText('$18.99\nDiner\nVisa')).toMatchObject({
      amount: '18.99',
      currency: 'USD',
    })
    expect(readWalletText('€12.40\nCafé\nVisa')).toMatchObject({
      amount: '12.40',
      currency: 'EUR',
    })
  })

  it('names a payment without a merchant « Apple Pay », without a card none', () => {
    expect(readWalletText('8,00 €')).toEqual({
      amount: '8,00',
      currency: 'EUR',
      merchant: 'Apple Pay',
      card: null,
    })
  })

  it('skips empty lines and Windows line ends', () => {
    expect(readWalletText('\r\n9,90 €\r\n\r\nMonop\r\nCB')).toMatchObject({
      amount: '9,90',
      merchant: 'Monop',
      card: 'CB',
    })
  })

  it.each([['Boulangerie\n12,40 €'], [''], ['douze euros\nCafé']])(
    '%j → nothing to note',
    (text) => {
      expect(readWalletText(text)).toBeNull()
    },
  )
})
