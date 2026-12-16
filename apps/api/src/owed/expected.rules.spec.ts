import { describe, expect, it } from 'vitest'
import {
  type ChargeReceivable,
  expectedDay,
  expectedRepayments,
  type SharedRecurringItem,
} from './expected.rules'

/** A monthly charge of 80 € shared half with Camille (synthetic). */
function shared(
  fields: Partial<SharedRecurringItem> = {},
): SharedRecurringItem {
  return {
    id: 'internet',
    name: 'Box internet',
    accountId: 'checking',
    contactId: 'camille',
    contactName: 'Camille',
    repaymentDay: 5,
    share: { bps: 5_000, amountCents: null },
    shareFrom: '2026-01-01',
    typicalAmountCents: 8_000,
    nextExpectedDate: '2026-12-12',
    active: true,
    endedOn: null,
    categoryColor: null,
    categoryIcon: null,
    occurrences: [],
    ...fields,
  }
}

const none = () => undefined

describe('expectedDay', () => {
  it('is the contact repayment day, capped at the month end', () => {
    expect(expectedDay('2026-12', 5)).toBe('2026-12-05')
    expect(expectedDay('2027-02', 31)).toBe('2027-02-28')
    expect(expectedDay('2027-02', null)).toBe('2027-02-28')
  })
})

describe('expectedRepayments', () => {
  it('expects the share of a charge not booked yet', () => {
    expect(
      expectedRepayments({
        items: [shared()],
        month: '2026-12',
        receivableOf: none,
      }),
    ).toMatchObject([
      {
        recurringItemId: 'internet',
        date: '2026-12-05',
        expectedCents: 4_000,
        receivedCents: 0,
        status: 'expected',
        receivableId: null,
        advances: [],
      },
    ])
  })

  it('counts what was paid ahead as received', () => {
    const advance = {
      id: 'a',
      amountCents: 1_500,
      transactionId: null,
      paidOn: '2026-11-30',
    }
    const [repayment] = expectedRepayments({
      items: [shared()],
      month: '2026-12',
      receivableOf: none,
      advancesOf: () => Object.freeze([advance]),
    })
    expect(repayment).toMatchObject({ receivedCents: 1_500, status: 'partial' })
    expect(repayment.advances).toEqual([advance])
  })

  it('expects nothing before the share starts, after a cancellation or off the month', () => {
    const month = { month: '2026-12', receivableOf: none }
    for (const item of [
      shared({ shareFrom: '2026-12-20' }),
      shared({ endedOn: '2026-12-01' }),
      shared({ nextExpectedDate: '2027-01-12' }),
      shared({ active: false }),
    ]) {
      expect(expectedRepayments({ items: [item], ...month })).toEqual([])
    }
  })

  it('follows the receivable of a booked charge, less what was let go', () => {
    const receivables: Record<string, ChargeReceivable> = {
      paid: {
        id: 'r1',
        amountCents: 4_000,
        repaidCents: 4_000,
        forgivenCents: 0,
      },
      part: {
        id: 'r2',
        amountCents: 4_000,
        repaidCents: 1_000,
        forgivenCents: 1_000,
      },
      gone: {
        id: 'r3',
        amountCents: 4_000,
        repaidCents: 0,
        forgivenCents: 4_000,
      },
    }
    const item = shared({
      occurrences: ['paid', 'part', 'gone'].map((transactionId) => ({
        transactionId,
        date: '2026-12-12',
        amountCents: 8_000,
      })),
    })
    expect(
      expectedRepayments({
        items: [item],
        month: '2026-12',
        receivableOf: (transactionId) => receivables[transactionId],
      }).map((r) => [
        r.receivableId,
        r.expectedCents,
        r.receivedCents,
        r.status,
      ]),
    ).toEqual([
      ['r1', 4_000, 4_000, 'received'],
      ['r2', 3_000, 1_000, 'partial'],
    ])
  })

  it('sorts by contact, then by item, in French', () => {
    const items = [
      shared({ id: 'b', name: 'Électricité', contactName: 'Zoé' }),
      shared({ id: 'c', name: 'Box', contactName: 'Zoé' }),
      shared({ id: 'a', name: 'Loyer', contactName: 'Ana' }),
    ]
    expect(
      expectedRepayments({ items, month: '2026-12', receivableOf: none }).map(
        (r) => r.recurringItemId,
      ),
    ).toEqual(['a', 'c', 'b'])
  })
})
