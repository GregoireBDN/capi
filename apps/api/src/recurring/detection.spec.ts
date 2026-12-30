import { describe, expect, it } from 'vitest'
import { defaultSection } from './detection'
import type { Occurrence } from './detect-types'
import { paidAgain } from './unfollowed'

/** A subscription is a criterion of the item, never a category (#1772). */
describe('defaultSection', () => {
  it('keeps a fixed-cost category a fixed charge, whatever its amount', () => {
    for (const slug of ['rent', 'insurance', 'telecom', 'energy'])
      for (const amountType of ['fixed', 'variable'] as const)
        expect(defaultSection(slug, amountType)).toEqual({
          isFixedCost: true,
          isSubscription: false,
        })
  })

  it('shows a fixed price filed under a subscription subject as one', () => {
    for (const slug of ['leisure', 'sport', 'digital'])
      expect(defaultSection(slug, 'fixed')).toEqual({
        isFixedCost: true,
        isSubscription: true,
      })
    expect(defaultSection('leisure', 'variable')).toEqual({
      isFixedCost: false,
      isSubscription: false,
    })
  })

  it('leaves the rest variable, the old category included', () => {
    for (const slug of ['taxes', 'transport', 'subscriptions', null, undefined])
      expect(defaultSection(slug, 'fixed')).toEqual({
        isFixedCost: false,
        isSubscription: false,
      })
  })
})

describe('paidAgain', () => {
  const charge = (date: string, amountCents = 899): Occurrence => ({
    transactionId: date,
    date,
    amountCents,
    merchant: null,
    categoryId: null,
  })

  it('is false for one charge', () => {
    expect(paidAgain([charge('2026-10-04')], 899)).toBe(false)
  })

  it('is true for two charges at the same price a month apart', () => {
    expect(paidAgain([charge('2026-09-04'), charge('2026-10-04')], 899)).toBe(
      true,
    )
    // The bank books a weekend's charge a few days later.
    expect(paidAgain([charge('2026-09-04'), charge('2026-10-07')], 899)).toBe(
      true,
    )
  })

  it('is false for two purchases close together or far apart', () => {
    expect(paidAgain([charge('2026-10-01'), charge('2026-10-04')], 899)).toBe(
      false,
    )
    expect(paidAgain([charge('2026-07-04'), charge('2026-10-04')], 899)).toBe(
      false,
    )
  })

  it('is false when the price differs', () => {
    expect(
      paidAgain([charge('2026-09-04', 1_250), charge('2026-10-04')], 899),
    ).toBe(false)
  })
})
