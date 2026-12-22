import { describe, expect, it } from 'vitest'
import { learnedRepaymentDay, repaymentDayOf } from './repayment-day.rules'

describe('learnedRepaymentDay (#1245)', () => {
  it('is null without any repayment', () => {
    expect(learnedRepaymentDay([])).toBeNull()
  })

  it('takes the median day, the lower middle when even', () => {
    expect(
      learnedRepaymentDay(['2026-10-04', '2026-11-06', '2026-12-05']),
    ).toBe(5)
    expect(learnedRepaymentDay(['2026-11-03', '2026-12-09'])).toBe(3)
  })

  it('learns from the latest six repayments only, one per date', () => {
    const old = ['2026-01-28', '2026-02-28', '2026-03-28']
    const recent = [
      '2026-07-02',
      '2026-08-02',
      '2026-09-03',
      '2026-10-02',
      '2026-11-02',
      '2026-12-02',
    ]
    expect(learnedRepaymentDay([...recent, ...old, '2026-12-02'])).toBe(2)
  })

  it('keeps a late day as it is', () => {
    expect(
      learnedRepaymentDay(['2026-11-30', '2026-12-31', '2026-10-31']),
    ).toBe(31)
  })
})

describe('repaymentDayOf', () => {
  it('prefers the learned day, then the typed one', () => {
    expect(repaymentDayOf(5, 20)).toBe(5)
    expect(repaymentDayOf(null, 20)).toBe(20)
    expect(repaymentDayOf(undefined, null)).toBeNull()
  })
})
