import { describe, expect, it } from 'vitest'
import type { RecurringItem } from './recurring'
import { recurringItem } from './recurring.fixture'
import { yearAhead, yearLines } from './year-ahead'

const TODAY = '2026-12-22'

function prepaid(overrides: Partial<RecurringItem>): RecurringItem {
  return recurringItem({
    termMonths: 12,
    cadence: 'yearly',
    typicalAmountCents: 12_000,
    renewalDate: '2027-03-10',
    ...overrides,
  })
}

const totals = (items: RecurringItem[], today = TODAY) =>
  Object.fromEntries(
    yearAhead(items, today)
      .months.filter((m) => m.totalCents > 0)
      .map((m) => [m.month, m.totalCents]),
  )

describe('yearAhead', () => {
  it('lists the 12 months after the current one', () => {
    const { months } = yearAhead([], TODAY)
    expect(months).toHaveLength(12)
    expect(months[0].month).toBe('2027-01')
    expect(months[11].month).toBe('2027-12')
  })

  it('puts a yearly charge once, in its month', () => {
    expect(totals([prepaid({})])).toEqual({ '2027-03': 12_000 })
  })

  it('repeats a quarterly charge, this month kept out of the year', () => {
    const water = prepaid({
      termMonths: 3,
      cadence: 'quarterly',
      typicalAmountCents: 8_400,
      renewalDate: '2026-12-27',
    })
    expect(totals([water])).toEqual({
      '2027-03': 8_400,
      '2027-06': 8_400,
      '2027-09': 8_400,
      '2027-12': 8_400,
    })
    const year = yearAhead([water], TODAY)
    expect(year.totalCents).toBe(33_600)
    expect(year.restOfMonthCents).toBe(8_400)
  })

  it('leaves out a plan renewed after the window', () => {
    expect(
      totals([prepaid({ termMonths: 24, renewalDate: '2028-02-08' })]),
    ).toEqual({})
  })

  it('skips a renewal already past and keeps the next ones', () => {
    const item = prepaid({ termMonths: 3, renewalDate: '2026-12-05' })
    expect(Object.keys(totals([item]))[0]).toBe('2027-03')
    expect(yearAhead([item], TODAY).restOfMonthCents).toBe(0)
  })

  it('never counts a charge on or after the cancellation', () => {
    const item = prepaid({
      termMonths: 3,
      renewalDate: '2027-01-15',
      endedOn: '2027-04-15',
    })
    expect(totals([item])).toEqual({ '2027-01': 12_000 })
    expect(totals([prepaid({ endedOn: '2026-12-01', ended: true })])).toEqual(
      {},
    )
  })

  it('ignores what is not a followed prepaid debit', () => {
    expect(
      totals([
        prepaid({ status: 'suggested' }),
        prepaid({ status: 'dismissed' }),
        prepaid({ direction: 'credit' }),
        prepaid({ active: false }),
        recurringItem({ cadence: 'monthly' }),
      ]),
    ).toEqual({})
  })

  it('counts the owner’s part of a shared charge', () => {
    const item = prepaid({
      typicalAmountCents: 9_001,
      yearlyCostCents: 9_001,
      ownYearlyCostCents: 4_501,
      share: {
        contactId: 'c-1',
        contactName: 'Camille',
        bps: 5_000,
        amountCents: null,
        from: '2026-01-01',
      },
    })
    expect(totals([item])).toEqual({ '2027-03': 4_501 })
  })

  it('keeps the 31st after a shorter month', () => {
    const { months } = yearAhead(
      [prepaid({ termMonths: 3, renewalDate: '2027-01-31' })],
      TODAY,
    )
    expect(months.flatMap((m) => m.charges.map((c) => c.date))).toEqual([
      '2027-01-31',
      '2027-04-30',
      '2027-07-31',
      '2027-10-31',
    ])
  })
})

describe('yearLines', () => {
  it('cuts a month into the sections of its charges', () => {
    const [march] = yearLines(
      yearAhead(
        [
          prepaid({ id: 'a' }),
          prepaid({ id: 'b', isSubscription: true, typicalAmountCents: 500 }),
          prepaid({ id: 'c', isFixedCost: false, typicalAmountCents: 300 }),
        ],
        TODAY,
      ),
    )
    expect(march.parts).toEqual([
      { key: 'subscription', value: 500 },
      { key: 'fixed', value: 12_000 },
      { key: 'variable', value: 300 },
    ])
  })

  it('keeps the charged months, each against the heaviest', () => {
    const lines = yearLines(
      yearAhead(
        [
          prepaid({ id: 'a', name: 'Assurance' }),
          prepaid({ id: 'b', name: 'Carte', typicalAmountCents: 4_000 }),
          prepaid({
            id: 'c',
            name: 'Eau',
            typicalAmountCents: 4_000,
            renewalDate: '2027-06-20',
          }),
        ],
        TODAY,
      ),
    )
    expect(lines).toEqual([
      {
        month: '2027-03',
        name: 'Mars',
        who: 'Assurance, Carte',
        totalCents: 16_000,
        share: 1,
        parts: [{ key: 'fixed', value: 16_000 }],
      },
      {
        month: '2027-06',
        name: 'Juin',
        who: 'Eau',
        totalCents: 4_000,
        share: 0.25,
        parts: [{ key: 'fixed', value: 4_000 }],
      },
    ])
  })

  it('has no line for a year with nothing to pay', () => {
    expect(yearLines(yearAhead([], TODAY))).toEqual([])
  })
})
