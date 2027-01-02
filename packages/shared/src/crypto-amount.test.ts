import { describe, expect, it } from 'vitest'
import { coinDetail, coinLine, readCoinAmount } from './crypto-amount'

const typed = { quantity: '', price: '', paid: '' }

describe('readCoinAmount (#1954)', () => {
  it('counts with the known price, and never with a typed one beside it', () => {
    expect(
      readCoinAmount({ ...typed, quantity: '0,5', price: '9' }, '1000'),
    ).toEqual({
      quantity: '0.5',
      priceEur: '1000',
      typedPriceEur: null,
      totalCents: 50_000,
      paidCents: null,
      ready: true,
    })
  })

  it('takes the typed price when none is known, and goes on without one', () => {
    const amount = { ...typed, quantity: '2' }
    expect(readCoinAmount({ ...amount, price: '100' }, null)).toMatchObject({
      typedPriceEur: '100',
      totalCents: 20_000,
    })
    expect(readCoinAmount(amount, null)).toMatchObject({
      totalCents: null,
      ready: true,
    })
  })

  it('waits for a quantity, and for what was paid to be readable', () => {
    expect(readCoinAmount(typed, '1000').ready).toBe(false)
    expect(
      readCoinAmount({ ...typed, quantity: '1', paid: 'abc' }, null).ready,
    ).toBe(false)
  })
})

it('keeps the note and the place a line already had', () => {
  const amount = readCoinAmount({ ...typed, quantity: '1' }, null)
  expect(
    coinLine({ id: 'bitcoin', symbol: 'btc', name: 'Bitcoin' }, amount, {
      location: 'Coffre',
      note: 'à garder',
    }),
  ).toMatchObject({ symbol: 'BTC', location: 'Coffre', note: 'à garder' })
})

it('says what one coin is worth once it is known', () => {
  expect(coinDetail('btc', null)).toBe('BTC')
  expect(coinDetail('btc', '82500')).toMatch(/^1\sBTC = 82.500,00\s€$/)
})
