import { describe, expect, it } from 'vitest'
import {
  orderReserves,
  RESERVES_HORIZON_MONTHS,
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
      },
      // 900 + 600 = 1 500 at 300 a month: 5 months.
      {
        id: 'trip',
        remainingCents: 600_00,
        monthsToFull: 5,
        fullMonth: '2027-05',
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

  it('never fills a reserve without a target, nor anything after it', () => {
    const fills = waterfall(
      [r('open', 50_00, null), r('after', 0, 100_00)],
      100_00,
      '2026-12',
    )
    expect(fills[0]).toMatchObject({ remainingCents: null, fullMonth: null })
    expect(fills[1]).toMatchObject({ remainingCents: 100_00, fullMonth: null })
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
