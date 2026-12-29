import { describe, expect, it } from 'vitest'
import { formatWholeEuros } from './money'
import {
  cushionMonths,
  cushionTarget,
  fillRatio,
  fullText,
  heldCents,
  lastMonth,
  monthPart,
  movableReserves,
  reserveLabel,
} from './reserves'
import type { ReserveLine } from './reserves'

const reserve = (over: Partial<ReserveLine>): ReserveLine => ({
  name: 'Test',
  totalCents: 0,
  plannedCents: 0,
  targetCents: 1_000_00,
  monthsToFull: 3,
  fullMonth: '2027-03',
  ...over,
})

const euros = formatWholeEuros

describe('reserves format (#996)', () => {
  it('says when a jar is full in a few letters', () => {
    expect(fullText(reserve({ fullMonth: '2026-12' }), '2026-12')).toBe('déc')
    expect(fullText(reserve({}), '2026-12')).toBe('mars 27')
    expect(fullText(reserve({ monthsToFull: 0 }), '2026-12')).toBe('Plein')
    expect(
      fullText(reserve({ monthsToFull: null, fullMonth: null }), '2026-12'),
    ).toBe('—')
  })

  it('offers last month’s amount until the plan follows it', () => {
    const plan = { monthlyIsTarget: true, lastMoved: { movedCents: 900_00 } }
    expect(lastMonth(plan)).toEqual({
      cents: 900_00,
      label: `Comme le mois dernier · ${euros(900_00)}`,
      name: `Comme le mois dernier, ${euros(900_00)}`,
    })
    expect(lastMonth({ ...plan, monthlyIsTarget: false })).toBeNull()
    expect(lastMonth({ ...plan, lastMoved: { movedCents: 0 } })).toBeNull()
    expect(lastMonth({ ...plan, lastMoved: null })).toBeNull()
  })

  it('fills a jar to its target, never past it', () => {
    expect(fillRatio(reserve({ totalCents: 250_00 }))).toBe(0.25)
    expect(fillRatio(reserve({ totalCents: 2_000_00 }))).toBe(1)
    expect(fillRatio(reserve({ targetCents: null, totalCents: 5_00 }))).toBe(0)
  })

  it('counts a cushion in months of expenses, rounded down', () => {
    expect(cushionMonths(5_400_00, 2_000_00)).toBe('2,7')
    expect(cushionMonths(100, null)).toBeNull()
    expect(cushionTarget(1_830_00)).toBe(5_500_00)
    expect(cushionTarget(null)).toBeNull()
  })

  it('adds up what the reserves hold, an overdrawn one for nothing', () => {
    expect(heldCents([{ totalCents: 300_00 }, { totalCents: -50_00 }])).toBe(
      300_00,
    )
  })

  it('moves only the reserves with a target, and never one alone', () => {
    const open = reserve({ targetCents: null })
    const a = reserve({ name: 'A' })
    const b = reserve({ name: 'B' })
    expect(movableReserves([a, b, open])).toEqual([a, b])
    expect(movableReserves([a, open])).toEqual([])
  })

  it('writes a reserve’s part of the month', () => {
    expect(monthPart(reserve({ plannedCents: 102_00 }))).toBe(
      `+${formatWholeEuros(102_00)}`,
    )
    expect(monthPart(reserve({}))).toBe('—')
    expect(monthPart(reserve({ monthsToFull: 0 }))).toBeNull()
  })

  it('reads a reserve’s card aloud', () => {
    expect(
      reserveLabel(
        reserve({ name: 'Vélo', totalCents: 250_00, plannedCents: 50_00 }),
        '2026-12',
      ),
    ).toBe(
      `Vélo, ${euros(250_00)} sur ${euros(1_000_00)}, ${euros(50_00)} par mois, plein en mars 27`,
    )
    expect(
      reserveLabel(
        reserve({ monthsToFull: 0, totalCents: 1_000_00 }),
        '2026-12',
      ),
    ).toBe(`Test, ${euros(1_000_00)} sur ${euros(1_000_00)}, plein`)
  })
})
