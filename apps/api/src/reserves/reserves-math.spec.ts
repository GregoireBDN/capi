import { describe, expect, it } from 'vitest'
import {
  dueShare,
  orderReserves,
  planMonthly,
  RESERVES_HORIZON_MONTHS,
  savingStreak,
  waterfall,
} from './reserves-math'

const r = (id: string, totalCents: number, targetCents: number | null) => ({
  id,
  totalCents,
  targetCents,
})

describe('waterfall (#996)', () => {
  it('fills the reserves in order, the rest flowing to the next', () => {
    const fills = waterfall(
      [r('cushion', 300_00, 1_200_00), r('trip', 0, 600_00)],
      300_00,
      '2026-12',
    )
    expect(fills).toEqual([
      {
        id: 'cushion',
        remainingCents: 900_00,
        monthsToFull: 3,
        fullMonth: '2027-03',
        firstMonthCents: 300_00,
      },
      // 900 + 600 = 1 500 at 300 a month: 5 months.
      {
        id: 'trip',
        remainingCents: 600_00,
        monthsToFull: 5,
        fullMonth: '2027-05',
        firstMonthCents: 0,
      },
    ])
  })

  it('rounds a partial month up', () => {
    const [fill] = waterfall([r('a', 0, 1_000_00)], 300_00, '2026-12')
    expect(fill.monthsToFull).toBe(4)
  })

  it('says a full reserve is full now and takes nothing from the plan', () => {
    const fills = waterfall(
      [r('full', 900_00, 500_00), r('next', 0, 200_00)],
      100_00,
      '2026-12',
    )
    expect(fills[0]).toMatchObject({
      remainingCents: 0,
      monthsToFull: 0,
      fullMonth: '2026-12',
    })
    expect(fills[1]).toMatchObject({ monthsToFull: 2, fullMonth: '2027-02' })
  })

  it('never fills a reserve without a target; its share is spent all the same', () => {
    const fills = waterfall(
      [
        { ...r('open', 50_00, null), monthlyCents: 50_00 },
        r('after', 0, 100_00),
      ],
      100_00,
      '2026-12',
    )
    expect(fills[0]).toMatchObject({ remainingCents: null, fullMonth: null })
    // 50 a month left for it: 2 months.
    expect(fills[1]).toMatchObject({ remainingCents: 100_00, monthsToFull: 2 })
  })

  it('pays each reserve its own share first, the rest down the waterfall', () => {
    const fills = waterfall(
      [
        r('cushion', 0, 1_000_00),
        { ...r('trip', 0, 300_00), monthlyCents: 100_00 },
      ],
      300_00,
      '2026-12',
    )
    // Trip 100 a month: full after 3 months; cushion 200, then 300 once
    // the trip is full: 600 after 3, + 300 a month → 5 months (1 200 ≥ 1 000).
    expect(fills.map((f) => f.monthsToFull)).toEqual([5, 3])
  })

  it('pays the shares in order while the monthly amount lasts', () => {
    const fills = waterfall(
      [
        { ...r('a', 0, 100_00), monthlyCents: 100_00 },
        { ...r('b', 0, 100_00), monthlyCents: 100_00 },
      ],
      100_00,
      '2026-12',
    )
    expect(fills.map((f) => f.monthsToFull)).toEqual([1, 2])
  })

  it('gives no date without a positive monthly amount', () => {
    for (const monthly of [null, 0, -100_00]) {
      const [fill] = waterfall([r('a', 0, 100_00)], monthly, '2026-12')
      expect(fill).toMatchObject({ remainingCents: 100_00, monthsToFull: null })
    }
  })

  it('stops at the horizon', () => {
    const [inside, beyond] = waterfall(
      [r('a', 0, RESERVES_HORIZON_MONTHS * 100), r('b', 0, 1)],
      100,
      '2026-12',
    )
    expect(inside.monthsToFull).toBe(RESERVES_HORIZON_MONTHS)
    expect(beyond).toMatchObject({ monthsToFull: null, fullMonth: null })
  })
})

describe('orderReserves', () => {
  const list = [
    { id: 'a', targetCents: 1 },
    { id: 'b', targetCents: null },
    { id: 'c', targetCents: 1 },
    { id: 'd', targetCents: 1 },
  ]

  it('keeps the saved order first, then the others as given', () => {
    expect(orderReserves(list, ['d', 'gone', 'a']).map((x) => x.id)).toEqual([
      'd',
      'a',
      'c',
      'b',
    ])
  })

  it('puts a reserve without a target last even when saved first', () => {
    expect(orderReserves(list, ['b', 'c']).map((x) => x.id)).toEqual([
      'c',
      'a',
      'd',
      'b',
    ])
  })
})

describe('savingStreak', () => {
  const m = (month: string, savedCents: number, complete = true) => ({
    month,
    savedCents,
    complete,
  })

  it('counts the complete months in a row at the plan amount, back from the last', () => {
    expect(
      savingStreak(
        [
          m('2026-08', 700_00),
          m('2026-09', 100_00),
          m('2026-10', 600_00),
          m('2026-11', 650_00),
          m('2026-12', 50_00, false),
        ],
        600_00,
      ),
    ).toBe(2)
  })

  it('is none without a positive amount', () => {
    expect(savingStreak([m('2026-11', 900_00)], null)).toBe(0)
    expect(savingStreak([m('2026-11', 900_00)], 0)).toBe(0)
  })
})

describe('dueShare (#1075)', () => {
  it('spreads what is missing over the months up to the due month, rounded up to whole euros', () => {
    // January to July: 7 months.
    expect(dueShare(900_00, '2027-07-01', '2026-12')).toBe(128_58 + 42)
    expect(dueShare(600_00, '2027-03-31', '2026-12')).toBe(200_00)
  })

  it('asks for all that is missing when the due month is this one or past', () => {
    expect(dueShare(300_00, '2026-12-20', '2026-12')).toBe(300_00)
    expect(dueShare(300_00, '2026-10-01', '2026-12')).toBe(300_00)
  })

  it('is none without a target, a date or anything missing', () => {
    expect(dueShare(null, '2027-07-01', '2026-12')).toBeNull()
    expect(dueShare(300_00, null, '2026-12')).toBeNull()
    expect(dueShare(0, '2027-07-01', '2026-12')).toBeNull()
  })
})

describe('planMonthly (#1075)', () => {
  it('takes the owner’s amount first', () => {
    expect(planMonthly(500_00, 900_00, 100_00)).toEqual({
      cents: 500_00,
      source: 'target',
    })
  })

  it('else what was moved to savings last month, even when the average is negative', () => {
    expect(planMonthly(null, 930_00, -72_00)).toEqual({
      cents: 930_00,
      source: 'lastMonth',
    })
  })

  it('else the average, only when positive', () => {
    expect(planMonthly(null, -40_00, 120_00)).toEqual({
      cents: 120_00,
      source: 'average',
    })
    expect(planMonthly(null, 0, -72_00)).toEqual({ cents: null, source: null })
  })
})

describe('waterfall first month (#1075)', () => {
  it('says what each reserve gets in the first month, share then waterfall', () => {
    const fills = waterfall(
      [
        r('cushion', 0, 9_000_00),
        { ...r('trip', 600_00, 1_500_00), monthlyCents: 130_00 },
      ],
      900_00,
      '2026-12',
    )
    expect(fills.map((f) => f.firstMonthCents)).toEqual([770_00, 130_00])
  })
})
