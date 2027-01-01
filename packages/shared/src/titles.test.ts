import { describe, expect, it } from 'vitest'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  priceInput,
  titleBody,
  titleCode,
  titleDraft,
  titleFigures,
} from './titles'

const world = {
  isin: 'ZZ00MSCIWD03',
  name: 'ETF Monde fictif',
  ticker: 'MND',
  kind: 'etf' as const,
  priceEur: '612.4',
}

describe('a title being added (#1955)', () => {
  it('starts with the price already known, two decimals at least', () => {
    expect(titleDraft(world)).toEqual({
      title: world,
      quantity: '',
      price: '612,40',
      paid: '',
      heldCostEur: null,
    })
    expect(priceInput('0.1234')).toBe('0,1234')
    expect(priceInput(null)).toBe('')
  })

  it('starts from what is held of it already', () => {
    const held = { quantity: '2.5', unitCostEur: '401.125' }
    expect(titleDraft(world, held)).toMatchObject({
      quantity: '2,5',
      paid: '401,125',
    })
    expect(titleBody(titleDraft(world, held))).toEqual({
      name: world.name,
      quantity: '2.5',
      unitCostEur: '401.125',
    })
  })

  it('keeps an average exact, shown short', () => {
    const exact = '453.687519811106'
    const draft = titleDraft(world, { quantity: '21', unitCostEur: exact })
    expect(draft.paid).toBe('453,6875')
    expect(titleBody(draft).unitCostEur).toBe(exact)
    expect(titleBody({ ...draft, paid: '453,7' }).unitCostEur).toBe('453.7')
    expect(titleBody({ ...draft, paid: '' }).unitCostEur).toBeNull()
  })

  it('is worth something once it has both figures', () => {
    const draft = titleDraft(world)
    expect(titleFigures(draft)).toMatchObject({
      totalCents: null,
      ready: false,
    })
    expect(titleFigures({ ...draft, quantity: '5' })).toMatchObject({
      totalCents: 306_200,
      gain: null,
      ready: true,
    })
  })

  it('tells what was won or lost once what was paid is typed', () => {
    const draft = { ...titleDraft(world), quantity: '5' }
    const gained = (paid: string) => titleFigures({ ...draft, paid }).gain
    expect(gained('600')).toMatchObject({ cents: 6200 })
    expect(gained('600')?.text).toMatch(/^\+62,00\s€ · \+2,1\s%$/u)
    expect(gained('700')?.text).toMatch(/^-438,00\s€ · -12,5\s%$/u)
    // Received for free: no rate over nothing.
    expect(gained('0')?.text).toMatch(/^\+3\s062,00\s€$/u)
    expect(gained('12,3,4')).toBeNull()
  })

  it('says what it is under its name', () => {
    expect(titleCode(world)).toBe('MND · ETF')
    expect(titleCode({ ...world, ticker: null, kind: 'share' })).toBe('Action')
    expect(titleCode({ ...world, ticker: null, kind: null })).toBe(world.isin)
  })

  it('can be kept without a price, never with half of one', () => {
    const draft = { ...titleDraft({ ...world, priceEur: null }), quantity: '5' }
    expect(titleFigures(draft)).toMatchObject({ totalCents: null, ready: true })
    expect(titleFigures({ ...draft, price: '12,3,4' }).ready).toBe(false)
    expect(titleFigures({ ...draft, price: '0' }).ready).toBe(false)
    expect(titleFigures({ ...draft, paid: '12,3,4' }).ready).toBe(false)
    expect(titleFigures({ ...draft, paid: '0' }).ready).toBe(true)
  })

  it('sends a price only when it was typed', () => {
    const draft = { ...titleDraft(world), quantity: '5' }
    expect(titleBody(draft)).toEqual({
      name: world.name,
      quantity: '5',
      unitCostEur: null,
    })
    expect(titleBody({ ...draft, price: '613' })).toEqual({
      name: world.name,
      quantity: '5',
      unitCostEur: null,
      priceEur: '613',
    })
  })

  it('puts what was searched where it goes', () => {
    expect(handTitleStart(' fonds fictif 2030 ')).toEqual({
      name: 'fonds fictif 2030',
      isin: '',
    })
    expect(handTitleStart('zz00 msciwd03')).toEqual({
      name: '',
      isin: world.isin,
    })
  })

  it('takes one no list knows by its name and its code', () => {
    expect(handTitleErrors({ name: ' ', isin: '' })).toEqual({
      name: 'Écris son nom',
      isin: 'Écris son code',
    })
    expect(
      handTitleErrors({ name: 'Fonds fictif', isin: 'ZZ00MSCIWD04' }),
    ).toEqual({ isin: 'Ce code n’existe pas, vérifie-le' })
    const typed = { name: ' Fonds fictif ', isin: 'zz00 msci wd03' }
    expect(handTitleErrors(typed)).toEqual({})
    expect(handTitle(typed)).toEqual({
      isin: world.isin,
      name: 'Fonds fictif',
      ticker: null,
      kind: null,
      priceEur: null,
    })
  })
})
