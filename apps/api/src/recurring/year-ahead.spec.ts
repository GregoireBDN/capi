import { describe, expect, it } from 'vitest'
import type { RecurringItemDto } from './dto/recurring.dto'
import { yearAheadOf } from './year-ahead'

const TODAY = '2026-12-22'

/** A confirmed prepaid debit, synthetic: only what the rule reads. */
function prepaid(overrides: Partial<RecurringItemDto>): RecurringItemDto {
  return {
    id: 'item',
    name: 'Abonnement',
    direction: 'debit',
    status: 'confirmed',
    active: true,
    ended: false,
    endedOn: null,
    share: null,
    cadence: 'yearly',
    termMonths: 12,
    typicalAmountCents: 12_000,
    yearlyCostCents: 12_000,
    ownYearlyCostCents: 12_000,
    renewalDate: '2027-03-10',
    accountName: 'Compte courant',
    ...overrides,
  } as RecurringItemDto
}

describe('yearAheadOf (#1571)', () => {
  it('hands over the shared rule’s months, totals and charges', () => {
    const year = yearAheadOf(
      [
        prepaid({ id: 'a', name: 'Assurance' }),
        prepaid({
          id: 'b',
          name: 'Eau',
          termMonths: 3,
          cadence: 'quarterly',
          typicalAmountCents: 8_400,
          renewalDate: '2026-12-27',
        }),
      ],
      TODAY,
    )
    expect(year.months).toHaveLength(12)
    expect(year.months[0]?.month).toBe('2027-01')
    expect(year.months[2]).toEqual({
      month: '2027-03',
      totalCents: 20_400,
      charges: [
        {
          itemId: 'a',
          name: 'Assurance',
          date: '2027-03-10',
          amountCents: 12_000,
          termMonths: 12,
          accountName: 'Compte courant',
        },
        {
          itemId: 'b',
          name: 'Eau',
          date: '2027-03-27',
          amountCents: 8_400,
          termMonths: 3,
          accountName: 'Compte courant',
        },
      ],
    })
    expect(year.totalCents).toBe(12_000 + 4 * 8_400)
    // This month's renewal is still due, but before the year.
    expect(year.restOfMonthCents).toBe(8_400)
  })

  it('keeps out what the rule keeps out: a monthly debit, a suggestion', () => {
    const year = yearAheadOf(
      [
        prepaid({ termMonths: null, renewalDate: null, cadence: 'monthly' }),
        prepaid({ status: 'suggested' }),
      ],
      TODAY,
    )
    expect(year.totalCents).toBe(0)
    expect(year.months.every((m) => m.charges.length === 0)).toBe(true)
  })
})
