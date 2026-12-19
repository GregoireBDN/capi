import { describe, expect, it } from 'vitest'
import type { SelectRecurringItem } from '#/database/schema'
import type { UpdateRecurringItemDto } from './dto/recurring.dto'
import {
  checkUpdate,
  prepaidByCadence,
  updateChanges,
  updatedTerm,
} from './update.rules'

/** A suggested monthly debit, never touched by the owner. */
function item(fields: Partial<SelectRecurringItem> = {}): SelectRecurringItem {
  return {
    id: 'item',
    status: 'suggested',
    direction: 'debit',
    cadence: 'monthly',
    cadenceOverride: null,
    termMonths: null,
    renewalKeptOn: null,
    endedOn: null,
    ...fields,
  } as SelectRecurringItem
}

const dto = (fields: UpdateRecurringItemDto) => Object.freeze(fields)

describe('checkUpdate', () => {
  it('cancels only a confirmed item', () => {
    expect(() => checkUpdate(item(), dto({ endedOn: '2026-12-01' }))).toThrow(
      'Only a confirmed item can be cancelled',
    )
    expect(() =>
      checkUpdate(
        item({ status: 'confirmed' }),
        dto({ endedOn: '2026-12-01' }),
      ),
    ).not.toThrow()
  })

  it('keeps a renewal only on a prepaid item', () => {
    expect(() =>
      checkUpdate(item({ status: 'confirmed' }), dto({ keepRenewal: true })),
    ).toThrow('Only a prepaid item has a renewal')
  })

  it('prepays only a confirmed debit', () => {
    expect(() =>
      checkUpdate(item({ direction: 'credit' }), dto({ termMonths: 12 })),
    ).toThrow('Only a debit can be prepaid')
    expect(() =>
      checkUpdate(item(), dto({ termMonths: 12, status: 'dismissed' })),
    ).toThrow('Only a confirmed item can be prepaid')
  })
})

describe('updatedTerm', () => {
  it('takes the new term, or keeps the old one', () => {
    expect(updatedTerm(item({ termMonths: 12 }), dto({}))).toBe(12)
    expect(
      updatedTerm(item({ termMonths: 12 }), dto({ termMonths: null })),
    ).toBe(null)
  })
})

describe('updateChanges', () => {
  it('confirms an item given a prepaid term, and forgets its renewal', () => {
    expect(updateChanges(item(), dto({ termMonths: 12 }))).toMatchObject({
      status: 'confirmed',
      termMonths: 12,
      renewalKeptOn: null,
      amountCents: null,
      creditCents: null,
    })
  })

  it('drops the cancellation and term of an item leaving « confirmed »', () => {
    const confirmed = item({ status: 'confirmed', termMonths: 12 })
    expect(updateChanges(confirmed, dto({ status: 'dismissed' }))).toEqual({
      status: 'dismissed',
      endedOn: null,
      termMonths: null,
      renewalKeptOn: null,
    })
  })

  it('clears the cadence override when the detected one is chosen', () => {
    const overridden = item({ status: 'confirmed', cadenceOverride: 'yearly' })
    expect(updateChanges(overridden, dto({ cadence: 'monthly' }))).toEqual({
      cadenceOverride: null,
    })
  })

  it('makes a subscription a fixed cost, and refuses one that is not', () => {
    expect(updateChanges(item(), dto({ isSubscription: true }))).toMatchObject({
      isSubscription: true,
      isFixedCost: true,
    })
    expect(updateChanges(item(), dto({ isFixedCost: false }))).toMatchObject({
      isFixedCost: false,
      isSubscription: false,
    })
    expect(() =>
      updateChanges(item(), dto({ isSubscription: true, isFixedCost: false })),
    ).toThrow('A subscription is a fixed cost')
  })

  it('prices a prepaid item by its payment only', () => {
    const prepaid = item({ status: 'confirmed', termMonths: 12 })
    expect(() => updateChanges(prepaid, dto({ amountCents: 1_000 }))).toThrow(
      'A prepaid item is priced by its payment',
    )
    expect(() =>
      updateChanges(item({ direction: 'credit' }), dto({ creditCents: 500 })),
    ).toThrow('Only a debit charged every period has a credit')
  })

  it('leaves the item and the request untouched', () => {
    const before = Object.freeze(item({ status: 'confirmed' }))
    expect(() =>
      updateChanges(before, dto({ status: 'dismissed', name: 'Netflix' })),
    ).not.toThrow()
  })
})

describe('prepaidByCadence', () => {
  const yearly = item({ cadence: 'yearly' })

  it('prepays a yearly debit once it is confirmed', () => {
    expect(prepaidByCadence(yearly, dto({}), 'confirmed')).toBe(true)
    expect(prepaidByCadence(yearly, dto({}), 'suggested')).toBe(false)
  })

  it('leaves it to the owner when the request sets the term', () => {
    expect(
      prepaidByCadence(yearly, dto({ termMonths: null }), 'confirmed'),
    ).toBe(false)
  })

  it('prepays a confirmed item whose cadence changes', () => {
    const confirmed = item({ status: 'confirmed' })
    expect(prepaidByCadence(confirmed, dto({}), 'confirmed')).toBe(false)
    expect(
      prepaidByCadence(confirmed, dto({ cadence: 'yearly' }), 'confirmed'),
    ).toBe(true)
  })
})

describe('the owner’s mark (#1217)', () => {
  it('takes a logo, a category icon, the initial, or automatic', () => {
    for (const icon of ['brand:netflix', 'icon:tv', 'monogram', null]) {
      expect(updateChanges(item(), dto({ icon })).icon).toBe(icon)
    }
  })

  it('refuses another form', () => {
    expect(() => updateChanges(item(), dto({ icon: 'logo:netflix' }))).toThrow(
      'Unknown icon',
    )
  })
})

describe('the subscription kind (#1226)', () => {
  it('takes a kind of the list, or automatic', () => {
    for (const subscriptionKind of ['music', 'other', null] as const) {
      expect(
        updateChanges(item(), dto({ subscriptionKind })).subscriptionKind,
      ).toBe(subscriptionKind)
    }
  })

  it('leaves it alone when not sent', () => {
    expect(updateChanges(item(), dto({}))).not.toHaveProperty(
      'subscriptionKind',
    )
  })
})
