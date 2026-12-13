import { describe, expect, it } from 'vitest'
import type { ReserveDto } from '#/api/types.gen'
import { cushionMonths, cushionTarget, fillRatio, fullText } from './format'

const reserve = (over: Partial<ReserveDto>): ReserveDto => ({
  envelopeId: 'a',
  name: 'Test',
  icon: null,
  color: null,
  rank: 1,
  totalCents: 0,
  monthlyCents: null,
  shareIsOwn: false,
  plannedCents: 0,
  targetCents: 1_000_00,
  dueDate: null,
  remainingCents: 1_000_00,
  monthsToFull: 3,
  fullMonth: '2027-03',
  late: false,
  ...over,
})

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
})
