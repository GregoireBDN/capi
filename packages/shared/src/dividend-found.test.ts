import { afterEach, describe, expect, it } from 'vitest'
import { applyDiscreet } from './discreet'
import { beforeTax, foundDay, foundFacts, withIds } from './dividend-found'

/** Synthetic data only. */
const found = {
  announcedId: 'a',
  accountId: 'pea',
  accountName: 'PEA',
  paidOn: '2026-12-03',
  quantity: '3',
  amountPerShare: '5.5',
  currency: 'EUR',
}
const plain = (text: string) => text.replace(/\s/gu, ' ')

describe('dividends found (#1658)', () => {
  afterEach(() => applyDiscreet(false))

  it('says how the amount was found, every decimal kept', () => {
    const say = (over: Partial<typeof found>) =>
      plain(beforeTax({ ...found, ...over }).value)
    expect(say({})).toBe('3 × 5,50 €')
    expect(say({ quantity: '2.5', amountPerShare: '0.385' })).toBe(
      '2,5 × 0,385 €',
    )
    expect(say({ amountPerShare: '0.26', currency: 'USD' })).toBe('3 × 0,26 $')
    expect(say({ amountPerShare: '2', currency: 'CHF' })).toBe('3 × 2,00 CHF')
  })

  it('hides the amount in discreet mode', () => {
    applyDiscreet(true)
    expect(beforeTax(found).value).not.toContain('5,50')
  })

  it('says its day, with the year of another one', () => {
    expect(plain(foundDay(found, '2026-12-20'))).toBe('Dividende du 3 déc.')
    expect(foundDay(found, '2027-01-02')).toContain('2026')
  })

  it('names the account only when the same dividend is on two', () => {
    const other = { ...found, accountId: 'cto', accountName: 'Compte-titres' }
    expect(foundFacts(found, [found])).toHaveLength(1)
    expect(foundFacts(other, [found, other])[1]).toEqual({
      label: 'Compte',
      value: 'Compte-titres',
    })
    const ids = withIds([found, other]).map(({ id }) => id)
    expect(new Set(ids).size).toBe(2)
  })
})
