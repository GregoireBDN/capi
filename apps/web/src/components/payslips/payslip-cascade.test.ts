import { describe, expect, it } from 'vitest'
import type { PayslipDto, PayslipLineDto } from '#/api/types.gen'
import { barOf, cascadeOf, formatRate } from './payslip-cascade'

// A fictional payslip (#842).
const line = (
  group: PayslipLineDto['group'],
  employeeCents: number | null,
  employerCents: number | null = null,
): PayslipLineDto => ({
  group,
  label: `Ligne ${group}`,
  baseCents: null,
  employeeRate: null,
  employeeCents,
  employerRate: null,
  employerCents,
})

const PAYSLIP: PayslipDto = {
  id: 'p',
  payMonth: '2026-11',
  employer: 'Employeur Fictif',
  grossCents: 300_000,
  netBeforeTaxCents: 225_000,
  incomeTaxCents: 10_000,
  netPaidCents: 215_000,
  netTaxableCents: 240_000,
  paidOn: '2026-11-28',
  lines: [
    line('pay', 300_000),
    line('retirement', -30_000, 45_000),
    line('csg', -28_000),
    line('mutual', -3_000, 3_000),
    line('relief', null, -10_000),
    line('meal_vouchers', -9_000, 9_000),
    line('adjustments', -5_000),
  ],
  incomeTaxRate: '4.5000',
  employerChargesCents: null,
  employerCostCents: null,
  transaction: null,
  proposedTransaction: null,
}

describe('cascadeOf', () => {
  it('takes each step from the gross down to the net paid', () => {
    const c = cascadeOf(PAYSLIP)
    expect(c).toMatchObject({
      gross: 300_000,
      contributions: 58_000,
      mutual: 3_000,
      mealVouchers: 9_000,
      adjustments: 5_000,
      tax: 10_000,
      taxRate: '4,5 %',
      paid: 215_000,
      detailed: true,
    })
    expect(c.groups.map((g) => g.name)).toEqual(['Retraite', 'CSG / CRDS'])
    expect(
      c.gross -
        c.contributions -
        c.mutual -
        c.mealVouchers -
        c.adjustments -
        c.tax,
    ).toBe(c.paid)
  })

  it('adds the employer’s part, its reliefs taken off', () => {
    const c = cascadeOf(PAYSLIP)
    expect(c.employer).toBe(47_000)
    expect(
      cascadeOf({ ...PAYSLIP, employerChargesCents: 48_000 }).employer,
    ).toBe(48_000)
  })

  it('without lines, shows the contributions as one step and no employer', () => {
    const c = cascadeOf({ ...PAYSLIP, lines: [], incomeTaxRate: null })
    expect(c).toMatchObject({
      contributions: 75_000,
      groups: [],
      employer: null,
      taxRate: null,
      detailed: false,
    })
  })
})

describe('barOf', () => {
  it('splits the gross into net, contributions, meal vouchers and tax', () => {
    const bar = barOf(PAYSLIP)
    expect(bar).toEqual({
      paid: 215_000,
      contributions: 66_000,
      resto: 9_000,
      tax: 10_000,
    })
    expect(bar.paid + bar.contributions + bar.resto + bar.tax).toBe(300_000)
  })
})

describe('formatRate', () => {
  it.each([
    ['5.3000', '5,3 %'],
    ['13.0000', '13 %'],
    ['0.0240', '0,024 %'],
  ])('%s → %s', (rate, shown) => {
    expect(formatRate(rate)).toBe(shown)
  })
})
