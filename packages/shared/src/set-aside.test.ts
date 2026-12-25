import { describe, expect, it } from 'vitest'
import type { YearAhead } from './year-ahead'
import {
  setAsideNote,
  setAsidePlan,
  yearDueDate,
  yearEnvelope,
} from './set-aside'

/** A synthetic year: `{ 3: 12_000 }` is 120 € in its third month. */
function year(
  due: Partial<Record<number, number>>,
  restOfMonthCents = 0,
): YearAhead {
  const months = Array.from({ length: 12 }, (_, i) => ({
    month: `2027-${String(i + 1).padStart(2, '0')}`,
    charges: [],
    totalCents: due[i + 1] ?? 0,
  }))
  return {
    months,
    totalCents: months.reduce((sum, m) => sum + m.totalCents, 0),
    restOfMonthCents,
  }
}

describe('setAsidePlan', () => {
  it('is a twelfth of the year, rounded up, when charges come late', () => {
    expect(setAsidePlan(year({ 12: 127_000 }), 0)).toEqual({
      monthlyCents: 10_600,
      nowCents: 10_600,
    })
  })

  it('asks for more now when a big charge comes first', () => {
    const plan = setAsidePlan(year({ 1: 18_600, 11: 42_000 }), 0)
    expect(plan).toEqual({ monthlyCents: 5_100, nowCents: 18_600 })
  })

  it('counts what the envelope already holds', () => {
    const plan = setAsidePlan(year({ 1: 18_600, 11: 42_000 }), 15_000)
    expect(plan.nowCents).toBe(5_100)
  })

  it('keeps what is held for a charge still due this month', () => {
    const plan = setAsidePlan(year({ 1: 18_600 }, 8_400), 8_400)
    expect(plan.nowCents).toBe(18_600)
  })

  it('asks for nothing once the year is covered', () => {
    expect(setAsidePlan(year({ 6: 12_000 }), 12_000).nowCents).toBe(0)
    expect(setAsidePlan(year({ 6: 12_000 }), 11_500).nowCents).toBe(500)
  })

  it('covers every charge when followed month after month', () => {
    const due: Partial<Record<number, number>> = {
      1: 18_600,
      3: 14_400,
      4: 1_400,
      9: 22_900,
      11: 42_000,
    }
    const plan = setAsidePlan(year(due), 0)
    let held = plan.nowCents
    for (let month = 1; month <= 12; month += 1) {
      held -= due[month] ?? 0
      expect(held).toBeGreaterThanOrEqual(0)
      held += plan.monthlyCents
    }
  })
})

describe('yearEnvelope', () => {
  const envelope = (name: string, archived = false) => ({
    id: name,
    name,
    archived,
  })

  it('finds the envelope by its name, never an archived one', () => {
    expect(yearEnvelope([envelope('Vacances')])).toBeNull()
    expect(yearEnvelope([envelope('Grosses échéances', true)])).toBeNull()
    expect(yearEnvelope([envelope(' grosses échéances ')])?.id).toBe(
      ' grosses échéances ',
    )
  })
})

describe('the envelope of the year', () => {
  it("is due the last day of the year's last month", () => {
    expect(
      yearDueDate({
        months: [{ month: '2027-01' }, { month: '2027-02' }] as never,
      }),
    ).toBe('2027-02-28')
    expect(yearDueDate({ months: [{ month: '2027-12' }] as never })).toBe(
      '2027-12-31',
    )
  })

  it('says a catch-up first, else where the money comes from', () => {
    expect(setAsideNote({ monthlyCents: 50_00, nowCents: 120_00 })).toMatch(
      /maintenant, puis/,
    )
    expect(setAsideNote({ monthlyCents: 50_00, nowCents: 50_00 })).toMatch(
      /libre/,
    )
  })
})
