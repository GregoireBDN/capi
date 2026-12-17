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
  },
  iOwe: { open: [item('sport', '2026-12-01', 1500, 1500)] },
} as unknown as Pick<ContactOwedDto, 'owedToMe' | 'iOwe'>

describe('transfer recap (#1178)', () => {
  const charges = [
    charge('fibre', '2026-12', 1500),
    charge('energie', '2026-12', 1432, 432),
    charge('ahead', '2026-12', 1000, 1000),
    charge('musique', '2027-01', 599),
  ]

  it('ticks the first month to come, never a charge already paid ahead', () => {
    const coming = comingLines(charges)
    expect(coming.map((l) => l.name)).toEqual(['fibre', 'energie', 'musique'])
    expect([...defaultTicks(coming)].sort()).toEqual(
      ['energie:2026-12', 'fibre:2026-12'].sort(),
    )
  })

  it('nets what they owe, what I owe and the ticked charges, in cents', () => {
    const ticks = defaultTicks(comingLines(charges))
    const recap = transferRecap(data, charges, ticks)
    expect(recap.theirs.map((l) => l.key)).toEqual(['a', 'b'])
    expect(recap.theirs[1]).toMatchObject({ cents: 90000, ofCents: null })
    expect(recap.theirsCents).toBe(95912)
    expect(recap.theirPayments).toEqual([
      expect.objectContaining({ name: 'Virement', cents: 45000 }),
    ])
    expect(recap.mineCents).toBe(1500)
    expect(recap.tickedCents).toBe(2500)
    expect(recap.netCents).toBe(95912 - 45000 - 1500 + 2500)
  })

  it('goes the other way when I owe more', () => {
    const recap = transferRecap(
      { owedToMe: { open: [] }, iOwe: data.iOwe } as never,
      [],
      new Set(),
    )
    expect(recap.netCents).toBe(-1500)
  })

  it('leaves out an unticked charge', () => {
    const recap = transferRecap(data, charges, new Set([chargeKey(charges[3])]))
    expect(recap.ticked.map((l) => l.name)).toEqual(['musique'])
    expect(recap.tickedCents).toBe(599)
  })
})
