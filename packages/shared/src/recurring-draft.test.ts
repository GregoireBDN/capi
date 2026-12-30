import { describe, expect, it } from 'vitest'
import {
  draftBody,
  draftErrors,
  draftOf,
  draftPeriod,
  periodOfCadence,
  periodPatch,
  previewItem,
} from './recurring-draft'
import { recurringItem } from './recurring.fixture'

const monthly = recurringItem({
  id: 'i1',
  name: 'Streamflix',
  isSubscription: true,
  isFixedCost: true,
  typicalAmountCents: 1_200,
  detectedAmountCents: 1_200,
  latestAmountCents: 1_200,
  yearlyCostCents: 14_400,
})

describe('draftBody', () => {
  it('sends no amount, term or icon left alone', () => {
    const body = draftBody(monthly, draftOf(monthly))
    expect(body).not.toHaveProperty('amountCents')
    expect(body).not.toHaveProperty('termMonths')
    expect(body).not.toHaveProperty('icon')
    expect(body.cadence).toBe(monthly.cadence)
  })

  it('clears the owner’s amount back to the detected one', () => {
    const typed = { ...monthly, amountOverrideCents: 999 }
    expect(
      draftBody(typed, { ...draftOf(typed), amount: '' }).amountCents,
    ).toBeNull()
  })

  it('sends a term without the cadence nor an amount typed before (#767)', () => {
    const body = draftBody(monthly, {
      ...draftOf(monthly),
      amount: '9,99',
      termMonths: 24,
    })
    expect(body.termMonths).toBe(24)
    expect(body).not.toHaveProperty('cadence')
    expect(body).not.toHaveProperty('amountCents')
  })

  it('leaves the section out of an income', () => {
    const income = { ...monthly, direction: 'credit' as const }
    expect(draftBody(income, draftOf(income))).not.toHaveProperty('isFixedCost')
  })
})

describe('draftErrors', () => {
  it('wants a name and an amount above zero', () => {
    const errors = draftErrors({ ...draftOf(monthly), name: ' ', amount: '0' })
    expect(errors.name).not.toBeNull()
    expect(errors.amount).not.toBeNull()
  })

  it('ignores an amount typed before the item became prepaid', () => {
    const draft = { ...draftOf(monthly), amount: '0', termMonths: 12 }
    expect(draftErrors(draft).amount).toBeNull()
  })
})

describe('previewItem', () => {
  it('is the item itself while nothing changed', () => {
    expect(previewItem(monthly, draftOf(monthly))).toBe(monthly)
  })

  it('follows the amount and the rhythm chosen', () => {
    const shown = previewItem(monthly, {
      ...draftOf(monthly),
      amount: '10,00',
      cadence: 'weekly',
    })
    expect(shown.typicalAmountCents).toBe(1_000)
    expect(shown.yearlyCostCents).toBe(52_000)
  })

  it('spreads the latest charge over a term', () => {
    const shown = previewItem(monthly, { ...draftOf(monthly), termMonths: 24 })
    expect(shown.monthlyEquivalentCents).toBe(50)
    expect(shown.yearlyCostCents).toBe(600)
  })
})

describe('« Rythme » as one question', () => {
  const credit = recurringItem({ direction: 'credit' })
  const prepaid = recurringItem({ termMonths: 24 })

  it('reads a quarter and a year as 3 and 12 months', () => {
    expect(periodOfCadence('weekly')).toBe('weekly')
    expect(periodOfCadence('quarterly')).toBe(3)
    expect(draftPeriod({ ...draftOf(monthly), cadence: 'yearly' })).toBe(12)
    expect(draftPeriod(draftOf(prepaid))).toBe(24)
  })

  it('keeps a quarter and a year a cadence, a longer period a term', () => {
    expect(periodPatch(monthly, 'weekly')).toEqual({
      cadence: 'weekly',
      termMonths: null,
    })
    expect(periodPatch(monthly, 12)).toEqual({
      cadence: 'yearly',
      termMonths: null,
    })
    expect(periodPatch(credit, 3)).toEqual({
      cadence: 'quarterly',
      termMonths: null,
    })
    expect(periodPatch(monthly, 24)).toEqual({ termMonths: 24 })
  })

  it('changes the term of a debit already paid for one', () => {
    expect(periodPatch(prepaid, 12)).toEqual({ termMonths: 12 })
    expect(periodPatch(prepaid, 'monthly')).toEqual({
      cadence: 'monthly',
      termMonths: null,
    })
  })
})
