import { describe, expect, it } from 'vitest'
import { monthShortcuts, payslipMonths, shortMonthTitle } from './month-picker'

describe('monthShortcuts', () => {
  it('offers this month and the month the data stops in', () => {
    expect(
      monthShortcuts({
        max: '2026-11',
        current: '2026-11',
        dataMonth: '2026-09',
      }),
    ).toEqual([
      { label: 'Ce mois', month: '2026-11' },
      { label: 'Dernières données', month: '2026-09' },
    ])
  })

  it('offers this month alone when the data reaches it, or is not known', () => {
    const only = [{ label: 'Ce mois', month: '2026-11' }]
    const now = { max: '2026-11', current: '2026-11' }
    expect(monthShortcuts({ ...now, dataMonth: '2026-11' })).toEqual(only)
    expect(monthShortcuts(now)).toEqual(only)
  })

  it('offers the last month of a page that stops before this one', () => {
    expect(
      monthShortcuts({
        max: '2026-10',
        current: '2026-11',
        dataMonth: '2026-11',
      }),
    ).toEqual([{ label: 'Dernier mois', month: '2026-10' }])
  })

  it('offers this month where months to come can be picked', () => {
    expect(
      monthShortcuts({
        max: '2027-11',
        current: '2026-11',
        dataMonth: '2026-09',
      }),
    ).toEqual([{ label: 'Ce mois', month: '2026-11' }])
  })
})

describe('shortMonthTitle', () => {
  it('starts with a capital, like the whole name', () => {
    expect(shortMonthTitle('2026-11')).toBe('Nov. 2026')
  })
})

describe('payslipMonths', () => {
  const payslips = [{ payMonth: '2026-11' }, { payMonth: '2026-10' }]

  it('says the months of the year read, and no other year empty', () => {
    const { withData, dataMonth } = payslipMonths({
      year: 2026,
      years: [2026, 2025],
      payslips,
    })
    expect(withData.has('2026-11')).toBe(true)
    expect(withData.has('2026-12')).toBe(false)
    expect(withData.has('2025-03')).toBe(true)
    expect(withData.has('2024-03')).toBe(false)
    expect(dataMonth).toBe('2026-11')
  })

  it('does not know the last payslip from an earlier year', () => {
    expect(
      payslipMonths({ year: 2026, years: [2027, 2026], payslips }).dataMonth,
    ).toBeUndefined()
  })
})
