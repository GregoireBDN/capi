import { describe, expect, it } from 'vitest'
import { usualPart } from './charge-part'
import {
  isIncomplete,
  newSubscription,
  nextChargeOn,
  ownPartCents,
  planBody,
  planFigures,
  shareWrong,
  withPayment,
} from './new-subscription'
import { recurringItem } from './recurring.fixture'

const TODAY = '2026-11-06'

/** Synthetic data only. */
const payment = {
  id: 't1',
  merchant: 'Hébergeur Exemple',
  rawLabel: 'PAIEMENT CB HEBERGEUR EXEMPLE',
  amountCents: -18_000,
  bookingDate: '2026-10-31',
  prepaidSuggestion: null,
}

describe('newSubscription', () => {
  it('starts empty, or from the plan being changed', () => {
    expect(newSubscription(null, TODAY)).toMatchObject({
      name: '',
      amount: '',
      rhythm: 'monthly',
      startsOn: TODAY,
      categoryId: null,
    })
    const item = recurringItem({
      name: 'Streamflix',
      typicalAmountCents: 1_299,
      cadence: 'weekly',
      nextExpectedDate: '2026-11-11',
    })
    expect(newSubscription(item, TODAY)).toMatchObject({
      name: 'Streamflix',
      amount: '12,99',
      rhythm: 'weekly',
      startsOn: '2026-11-11',
    })
  })
})

describe('withPayment', () => {
  const empty = newSubscription(null, TODAY)

  it('names it from the payment, never over a typed name', () => {
    const named = { ...empty, ...withPayment(empty, payment) }
    expect(named.name).toBe('Hébergeur Exemple')
    const other = { ...payment, id: 't2', merchant: 'Antivirus Exemple' }
    expect(withPayment(named, other).name).toBe('Antivirus Exemple')
    expect(withPayment({ ...named, name: 'Mon VPS' }, other).name).toBe(
      'Mon VPS',
    )
  })

  it('takes the term the payment suggests', () => {
    const suggested = {
      ...payment,
      prepaidSuggestion: { termMonths: 24, earlierOn: null },
    }
    expect(withPayment(empty, payment).termMonths).toBe(12)
    expect(withPayment(empty, suggested).termMonths).toBe(24)
  })
})

describe('isIncomplete', () => {
  const draft = {
    ...newSubscription(null, TODAY),
    name: 'Streamflix',
    amount: '12,99',
  }

  it('wants a name, a price and a first charge', () => {
    expect(isIncomplete(draft)).toBe(false)
    expect(isIncomplete({ ...draft, name: ' ' })).toBe(true)
    expect(isIncomplete({ ...draft, amount: '0' })).toBe(true)
    expect(isIncomplete({ ...draft, startsOn: '' })).toBe(true)
  })

  it('wants the payment of a prepaid one, not a price', () => {
    const prepaid = { ...draft, amount: '', rhythm: 'prepaid' as const }
    expect(isIncomplete(prepaid)).toBe(true)
    expect(isIncomplete({ ...prepaid, payment })).toBe(false)
  })

  it('refuses a part that is missing or above the price', () => {
    const shared = { ...draft, contactId: 'c1' }
    const fixed = (amount: string) => ({
      ...shared,
      part: { ...usualPart(), how: 'amount' as const, amount },
    })
    expect(shareWrong(fixed(''))).toBe(true)
    expect(shareWrong(fixed('13'))).toBe(true)
    expect(isIncomplete(fixed('5'))).toBe(false)
    expect(isIncomplete(shared)).toBe(false)
  })
})

describe('nextChargeOn', () => {
  it('is the first charge itself while it is to come', () => {
    expect(
      nextChargeOn({ from: TODAY, cadence: 'monthly', today: TODAY }),
    ).toBe(TODAY)
    expect(
      nextChargeOn({ from: '2026-10-30', cadence: 'weekly', today: TODAY }),
    ).toBe(TODAY)
  })

  it('is a period after a charge already made', () => {
    expect(
      nextChargeOn({
        from: TODAY,
        cadence: 'monthly',
        today: TODAY,
        after: true,
      }),
    ).toBe('2026-12-06')
    expect(
      nextChargeOn({
        from: '2026-11-03',
        cadence: 'weekly',
        today: TODAY,
        after: true,
      }),
    ).toBe('2026-11-10')
  })

  it('keeps the 31st after a shorter month', () => {
    expect(
      nextChargeOn({
        from: '2026-08-31',
        cadence: 'monthly',
        today: '2026-12-05',
      }),
    ).toBe('2026-12-31')
  })
})

describe('planFigures', () => {
  it('costs its price at each period', () => {
    expect(
      planFigures({
        rhythm: 'weekly',
        amountCents: 500,
        termMonths: 12,
        from: '2026-11-10',
        today: TODAY,
      }),
    ).toEqual({
      figureCents: 500,
      unit: 'semaine',
      nextOn: '2026-11-10',
      yearlyCents: 26_000,
    })
  })

  it('spreads a payment over its term', () => {
    expect(
      planFigures({
        rhythm: 'prepaid',
        amountCents: 18_000,
        termMonths: 24,
        from: '2026-10-31',
        today: TODAY,
      }),
    ).toEqual({
      figureCents: 750,
      unit: 'mois',
      nextOn: '2028-10-31',
      yearlyCents: 9_000,
    })
  })
})

describe('ownPartCents', () => {
  it('takes off a rate or an amount, never more than the charge', () => {
    const half = { contactId: 'c1', part: usualPart() }
    const five = {
      contactId: 'c1',
      part: { ...usualPart(), how: 'amount' as const, amount: '5' },
    }
    expect(ownPartCents(half, 1_199)).toBe(599)
    expect(ownPartCents(five, 1_299)).toBe(799)
    expect(ownPartCents(five, 300)).toBe(0)
    expect(ownPartCents({ ...five, contactId: '' }, 300)).toBe(300)
  })
})

describe('planBody', () => {
  it('sends cents, the cadence and the first day', () => {
    const draft = {
      ...newSubscription(null, TODAY),
      amount: '12,99',
      rhythm: 'weekly' as const,
    }
    expect(planBody(draft)).toEqual({
      amountCents: 1_299,
      cadence: 'weekly',
      startsOn: TODAY,
      creditCents: null,
    })
  })

  it('keeps a credit left only when there is one', () => {
    const draft = { ...newSubscription(null, TODAY), amount: '10', credit: '4' }
    expect(planBody(draft).creditCents).toBe(400)
  })
})
