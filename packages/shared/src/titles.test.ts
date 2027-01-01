import { describe, expect, it } from 'vitest'
import {
  handTitle,
  handTitleErrors,
  handTitleStart,
  priceInput,
  titleBody,
  titleDraft,
  titleFigures,
} from './titles'

const world = {
  isin: 'ZZ00MSCIWD03',
  name: 'ETF Monde fictif',
  ticker: 'MND',
  priceEur: '612.4',
}

describe('a title being added (#1955)', () => {
  it('starts with the price already known, two decimals at least', () => {
    expect(titleDraft(world)).toEqual({
      title: world,
      quantity: '',
      price: '612,40',
      paid: '',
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

  it('is worth something once it has both figures', () => {
    const draft = titleDraft(world)
    expect(titleFigures(draft)).toMatchObject({
      totalCents: null,
      ready: false,
    })
    expect(titleFigures({ ...draft, quantity: '5' })).toMatchObject({
      totalCents: 306_200,
      ready: true,
    })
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
      priceEur: null,
    })
  })
})
