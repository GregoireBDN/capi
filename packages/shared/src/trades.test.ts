import { describe, expect, it } from 'vitest'
import { addQuantities } from './holding'
import { tradeBody, tradeDraft, tradeFigures } from './trades'

const draft = (side: 'buy' | 'sell', quantity: string, price = '30,5') => ({
  side,
  quantity,
  price,
})

describe('titles bought and sold (#1956)', () => {
  it.each([
    ['12', '5', '17'],
    ['0.5', '0.25', '0.75'],
    ['12', '-5.5', '6.5'],
    ['0.3', '-0.3', '0'],
    ['0.1', '-0.25', '-0.15'],
    ['1.50', '0.50', '2'],
  ])('adds %s and %s, exact', (a, b, sum) => {
    expect(addQuantities(a, b)).toBe(sum)
  })

  it('opens on the latest price known', () => {
    expect(tradeDraft('buy', { priceEur: '612.4' })).toEqual(
      draft('buy', '', '612,40'),
    )
    expect(tradeDraft('sell', { priceEur: null }).price).toBe('')
  })

  it('says what it costs and what there is after', () => {
    expect(tradeFigures(draft('buy', '5'), '12')).toMatchObject({
      totalCents: 15_250,
      after: 'Tu en auras 17',
      refusal: null,
      ready: true,
    })
    expect(tradeFigures(draft('sell', '11,5'), '12').after).toBe(
      'Il t’en restera 0,5',
    )
    expect(tradeFigures(draft('sell', '12'), '12')).toMatchObject({
      after: 'Il ne t’en restera plus',
      ready: true,
    })
  })

  it('waits for a quantity and a price, and refuses more than there are', () => {
    expect(tradeFigures(draft('buy', ''), '12')).toMatchObject({
      totalCents: null,
      after: 'Tu en as 12',
      ready: false,
    })
    expect(tradeFigures(draft('buy', '1', ''), '12').ready).toBe(false)
    expect(tradeFigures(draft('sell', '13'), '12')).toMatchObject({
      after: 'Tu en as 12',
      refusal: 'C’est plus que ce que tu as',
      ready: false,
    })
  })

  it('sends exact decimals', () => {
    expect(tradeBody(draft('sell', '1,25', '1 030,5'), '12')).toEqual({
      side: 'sell',
      quantity: '1.25',
      unitPriceEur: '1030.5',
    })
  })
})
