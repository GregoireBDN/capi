import { describe, expect, it } from 'vitest'
import { formatWholeEuros } from './money'
import {
  cushionMonths,
  cushionTarget,
  fillRatio,
  fullText,
  heldCents,
  monthPart,
  movableReserves,
  reserveBar,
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
    expect(monthPart(reserve({}))).toBe(euros(0))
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

describe("a reserve's thick bar", () => {
  const bar = (over: Partial<ReserveLine>, late = false) =>
    reserveBar({ ...reserve(over), late }, '2026-12')

  it('writes what it holds in the solid part, the month and the target in the pale one', () => {
    expect(bar({ totalCents: 250_00, plannedCents: 50_00 })).toEqual({
      held: euros(250_00),
      target: euros(1_000_00),
      solid: 0.25,
      pale: 0.75,
      when: 'mars 27',
      late: false,
    })
  })

  it('has no solid part while it holds nothing, nor without a target', () => {
    expect(bar({})).toMatchObject({ solid: null, pale: 1 })
    expect(
      bar({ totalCents: 80_00, targetCents: null, fullMonth: null }),
    ).toMatchObject({ solid: null, pale: 1, target: null, when: null })
  })

  it('is all solid once full', () => {
    expect(
      bar({ totalCents: 1_000_00, monthsToFull: 0, plannedCents: 50_00 }),
    ).toMatchObject({ solid: 1, pale: null, when: null })
  })

  it('says no month to a reserve that gets nothing, and is late only with a month', () => {
    expect(bar({ totalCents: 10_00 }, true)).toMatchObject({
      when: null,
      late: false,
    })
    expect(bar({ plannedCents: 10_00 }, true).late).toBe(true)
  })
})
