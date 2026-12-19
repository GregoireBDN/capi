import { describe, expect, it } from 'vitest'
import type {
  ContactOwedDto,
  ExpectedRepaymentDto,
  ReceivableDto,
} from '#/api/types.gen'
import {
  chargeKey,
  comingLines,
  defaultTicks,
  transferRecap,
} from './transfer-recap'

/** Synthetic data only. */
const item = (id: string, date: string, amount: number, left: number) =>
  ({
    id,
    label: id,
    bookingDate: date,
    amountCents: amount,
    leftCents: left,
    repaidCents: amount - left,
    payments:
      amount > left
        ? [
            {
              id: `${id}-p`,
              transactionId: 'vir',
              amountCents: amount - left,
              paidOn: '2026-12-09',
              label: null,
            },
          ]
        : [],
    category: null,
  }) as ReceivableDto
const charge = (
  id: string,
  month: string,
  expected: number,
  received = 0,
): ExpectedRepaymentDto =>
  ({
    recurringItemId: id,
    name: id,
    month,
    date: `${month}-28`,
    expectedCents: expected,
    receivedCents: received,
    categoryColor: null,
  }) as ExpectedRepaymentDto
const data = {
  owedToMe: {
    open: [
      item('b', '2026-12-08', 90000, 45000),
      item('a', '2026-12-07', 5912, 5912),
      item('paid', '2026-12-01', 100, 0),
    ],
    history: [],
  },
  iOwe: { open: [item('sport', '2026-12-01', 1500, 1500)], history: [] },
} as unknown as Pick<ContactOwedDto, 'owedToMe' | 'iOwe'>

describe('transfer recap (#1178)', () => {
  const charges = [
    charge('fibre', '2026-12', 1500),
    charge('energie', '2026-12', 1432, 432),
    charge('ahead', '2026-12', 1000, 1000),
    charge('musique', '2027-01', 599),
  ]

  it('ticks every charge to come, never one already paid ahead', () => {
    const coming = comingLines(charges)
    expect(coming.map((l) => l.name)).toEqual(['fibre', 'energie', 'musique'])
    expect([...defaultTicks(coming)].sort()).toEqual(
      ['energie:2026-12', 'fibre:2026-12', 'musique:2027-01'].sort(),
    )
  })

  it('nets what they owe, what I owe and the ticked charges, in cents', () => {
    const ticks = defaultTicks(comingLines(charges))
    const recap = transferRecap(data, charges, { ticks })
    // Since the oldest open item (1 déc.): the one settled since shows too.
    expect(recap.from).toBe('2026-12-01')
    expect(recap.theirs.map((l) => l.key)).toEqual(['paid', 'a', 'b'])
    expect(recap.theirs[2]).toMatchObject({ cents: 90000, ofCents: null })
    expect(recap.theirsCents).toBe(96012)
    expect(recap.theirPayments).toEqual([
      expect.objectContaining({ name: 'Virement', cents: 45100 }),
    ])
    expect(recap.beforeCents).toBe(0)
    expect(recap.mineCents).toBe(1500)
    expect(recap.tickedCents).toBe(3099)
    expect(recap.netCents).toBe(95912 - 45000 - 1500 + 3099)
  })

  it('goes the other way when I owe more', () => {
    const recap = transferRecap(
      { owedToMe: { open: [], history: [] }, iOwe: data.iOwe } as never,
      [],
      { ticks: new Set() },
    )
    expect(recap.netCents).toBe(-1500)
  })

  it('starts at any expense, the older ones as one sum, the total unchanged (#1213)', () => {
    const ticks = defaultTicks(comingLines(charges))
    const all = transferRecap(data, charges, { ticks })
    const late = transferRecap(data, charges, {
      ticks,
      from: '2026-12-08',
    })
    expect(late.theirs.map((l) => l.key)).toEqual(['b'])
    expect(late.mine).toEqual([])
    expect(late.theirPayments.map((l) => l.cents)).toEqual([45100])
    // a (59,12 €) − sport (15 €) + the 1 € paid on « paid » after 8 déc.
    expect(late.beforeCents).toBe(5912 - 1500 + 100)
    expect(late.before.map((l) => [l.key, l.sign * l.cents])).toEqual([
      ['paid', 100],
      ['sport', -1500],
      ['a', 5912],
    ])
    expect(late.netCents).toBe(all.netCents)
  })

  it('shows what was settled since the start, every transfer and offsets left out', () => {
    const history = {
      owedToMe: {
        open: [],
        history: [
          {
            ...item('courses', '2026-12-02', 3000, 0),
            payments: [
              {
                id: 'p1',
                transactionId: 'vir2',
                amountCents: 2000,
                paidOn: '2026-12-10',
                label: 'VIR CAMILLE',
                offsetId: null,
              },
              {
                id: 'p2',
                transactionId: null,
                amountCents: 1000,
                paidOn: '2026-12-11',
                label: null,
                offsetId: 'o1',
              },
            ],
          },
        ],
      },
      iOwe: {
        open: [],
        history: [
          {
            ...item('cine', '2026-12-07', 1000, 0),
            payments: [
              {
                id: 'p3',
                transactionId: null,
                amountCents: 1000,
                paidOn: '2026-12-11',
                label: null,
                offsetId: 'o1',
              },
            ],
          },
        ],
      },
    } as unknown as Pick<ContactOwedDto, 'owedToMe' | 'iOwe'>
    const recap = transferRecap(history, [], {
      ticks: new Set(),
      from: '2026-12-01',
    })
    expect(recap.theirsCents - recap.theirPaymentsCents).toBe(1000)
    expect(recap.mineCents).toBe(1000)
    expect(recap.myPayments).toEqual([])
    expect(recap.beforeCents).toBe(0)
    expect(recap.netCents).toBe(0)
  })

  it('leaves out an unticked charge', () => {
    const recap = transferRecap(data, charges, {
      ticks: new Set([chargeKey(charges[3])]),
    })
    expect(recap.ticked.map((l) => l.name)).toEqual(['musique'])
    expect(recap.tickedCents).toBe(599)
  })
})
