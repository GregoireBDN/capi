import { describe, expect, it } from 'vitest'
import {
  refundSlices,
  chargeKey,
  comingWhen,
  comingLines,
  defaultTicks,
  transferRecap,
  wayWords,
} from './transfer-recap'
import type { RecapCharge, RecapData, RecapItem } from './transfer-recap'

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
  }) as RecapItem
const charge = (
  id: string,
  month: string,
  expected: number,
  received = 0,
): RecapCharge =>
  ({
    recurringItemId: id,
    name: id,
    month,
    date: `${month}-28`,
    expectedCents: expected,
    receivedCents: received,
    categoryColor: null,
  }) as RecapCharge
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
} as unknown as RecapData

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
      { owedToMe: { open: [], history: [] }, iOwe: data.iOwe },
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

  it('shows what was settled since the start, one line per transfer, both sides open (#1230)', () => {
    const history = {
      owedToMe: {
        open: [
          {
            ...item('courses', '2026-12-02', 3000, 1000),
            payments: [
              {
                id: 'p1',
                transactionId: 'vir2',
                amountCents: 2000,
                paidOn: '2026-12-10',
                label: 'VIR CAMILLE',
              },
            ],
          },
        ],
        history: [],
      },
      iOwe: { open: [item('cine', '2026-12-07', 1000, 1000)], history: [] },
    } as unknown as RecapData
    const recap = transferRecap(history, [], {
      ticks: new Set(),
      from: '2026-12-01',
    })
    expect(recap.theirPayments.map((l) => [l.name, l.cents])).toEqual([
      ['VIR CAMILLE', 2000],
    ])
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

describe('refundSlices', () => {
  const words = {
    text: (cents: number) => `${cents / 100} €`,
    when: 'le 5 janv.',
  }
  const said = (net: number, coming: number) =>
    refundSlices(net, coming, words).map(({ text }) => text)

  it('cuts the figure in today and to come, pale', () => {
    expect(refundSlices(54888, 47500, words)).toEqual([
      {
        size: 7388,
        text: '73.88 € aujourd’hui',
        mine: true,
        pale: false,
        owe: false,
      },
      {
        size: 47500,
        text: '475 € le 5 janv.',
        mine: true,
        pale: true,
        owe: false,
      },
    ])
  })

  it('reads the same when the owner owes, marked as his', () => {
    expect(said(-6000, -4000)).toEqual(['20 € aujourd’hui', '40 € le 5 janv.'])
    expect(refundSlices(-6000, -4000, words).every(({ owe }) => owe)).toBe(true)
  })

  it('says who owes a part that goes the other way', () => {
    expect(said(45800, 47500)).toEqual(['Vous devez 17 €', '475 € le 5 janv.'])
    expect(said(-9000, -12000)).toEqual([
      'On vous doit 30 €',
      '120 € le 5 janv.',
    ])
    expect(said(5000, -1000)).toEqual(['60 € aujourd’hui', 'Vous devrez 10 €'])
    expect(said(-5000, 1000)).toEqual([
      '60 € aujourd’hui',
      'On vous devra 10 €',
    ])
  })

  it('says « à venir » without a day', () => {
    expect(refundSlices(100, 100, { ...words, when: null })[0].text).toBe(
      '1 € à venir',
    )
  })

  it('is one slice when all is today or all to come, none with nothing', () => {
    expect(said(7388, 0)).toEqual(['73.88 € aujourd’hui'])
    expect(said(47500, 47500)).toEqual(['475 € le 5 janv.'])
    expect(said(0, 0)).toEqual([])
  })
})

describe('comingWhen', () => {
  const day = (date: string) => date.slice(8)

  it('says the day, or the last of several', () => {
    expect(comingWhen([{ date: '2027-01-05' }], day)).toBe('le 05')
    expect(
      comingWhen(
        [
          { date: '2027-01-05' },
          { date: '2026-12-31' },
          { date: '2027-01-05' },
        ],
        day,
      ),
    ).toBe('d’ici le 05')
    expect(comingWhen([], day)).toBeNull()
  })
})

describe('wayWords', () => {
  it('says who owes, nothing once all is paid', () => {
    const when = 'le 5 janv.'
    expect(wayWords({ net: 100, when: null })).toBe('Vous doit')
    expect(wayWords({ net: -100, when })).toBe('Vous lui devez')
    expect(wayWords({ net: 0, when })).toBe('Quittes')
    expect(wayWords({ net: 0, when: null })).toBeNull()
  })
})
