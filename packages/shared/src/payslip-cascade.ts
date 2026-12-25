/**
 * Shared by the web and the phone (#1345). A payslip read from the gross down to the net paid (#842, the owner's
 * « A · Cascade »): each step takes its share of the gross, the
 * contributions open on their families, the employer's part comes apart.
 * Amounts are cents, positive: a step says itself whether it takes.
 */

export type LineGroup =
  | 'pay'
  | 'health'
  | 'mutual'
  | 'retirement'
  | 'family'
  | 'unemployment'
  | 'csg'
  | 'other_contributions'
  | 'relief'
  | 'meal_vouchers'
  | 'adjustments'

/** A printed line of a payslip, as the API gives it. */
export interface PayslipLine {
  group: LineGroup
  label: string
  employeeRate: string | null
  employeeCents: number | null
  employerRate: string | null
  employerCents: number | null
}

/** What the cascade reads of a payslip. */
export interface PayslipFigures {
  grossCents: number
  netBeforeTaxCents: number
  incomeTaxCents: number
  netPaidCents: number
  incomeTaxRate: string | null
  employerChargesCents: number | null
  lines: PayslipLine[]
}

/** The families of contributions, in the order they are shown. */
const CONTRIBUTIONS: LineGroup[] = [
  'retirement',
  'csg',
  'health',
  'unemployment',
  'family',
  'other_contributions',
]

const GROUP_NAMES: Record<LineGroup, string> = {
  pay: 'Salaire',
  health: 'Santé',
  mutual: 'Mutuelle',
  retirement: 'Retraite',
  family: 'Famille',
  unemployment: 'Chômage',
  csg: 'CSG / CRDS',
  other_contributions: 'Autres',
  relief: 'Exonérations',
  meal_vouchers: 'Titres-restaurant',
  adjustments: 'Autres retenues',
}

export interface CascadeGroup {
  group: LineGroup
  name: string
  /** What it takes from the pay (or, on the employer's side, costs). */
  cents: number
  lines: PayslipLine[]
}

export interface Cascade {
  gross: number
  /** Social contributions taken from the gross, mutuelle aside. */
  contributions: number
  /** Their families, largest first; empty without lines. */
  groups: CascadeGroup[]
  mutual: number
  mealVouchers: number
  /** Anything else between the contributions and the net (± ). */
  adjustments: number
  tax: number
  /** `5,3 %`, when known. */
  taxRate: string | null
  paid: number
  /** Paid by the employer on top of the gross; null when unknown. */
  employer: number | null
  employerGroups: CascadeGroup[]
  /** Whether the lines were read (a PDF), or only the five figures typed. */
  detailed: boolean
}

const taken = (lines: PayslipLine[]) =>
  -lines.reduce((sum, line) => sum + (line.employeeCents ?? 0), 0)
const charged = (lines: PayslipLine[]) =>
  lines.reduce((sum, line) => sum + (line.employerCents ?? 0), 0)

/** « 5.3000 » → « 5,3 % ». */
export function formatRate(rate: string): string {
  const [whole, decimals = ''] = rate.split('.')
  const trimmed = decimals.replace(/0+$/, '')
  return `${Number(whole)}${trimmed ? `,${trimmed}` : ''} %`
}

export function cascadeOf(payslip: PayslipFigures): Cascade {
  const lines = payslip.lines
  const of = (group: LineGroup) => lines.filter((l) => l.group === group)
  const detailed = lines.length > 0
  const groups = CONTRIBUTIONS.map((group) => ({
    group,
    name: GROUP_NAMES[group],
    cents: taken(of(group)),
    lines: of(group).filter((l) => l.employeeCents),
  }))
    .filter((g) => g.cents !== 0)
    .sort((a, b) => b.cents - a.cents)
  const mutual = taken(of('mutual'))
  const mealVouchers = taken(of('meal_vouchers'))
  const adjustments = taken(of('adjustments'))
  const beforeTaxGap = payslip.grossCents - payslip.netBeforeTaxCents
  const contributions = detailed
    ? groups.reduce((sum, g) => sum + g.cents, 0)
    : beforeTaxGap

  const employerGroups = (
    [...CONTRIBUTIONS, 'mutual', 'meal_vouchers', 'relief'] as LineGroup[]
  )
    .map((group) => ({
      group,
      name: GROUP_NAMES[group],
      cents: charged(of(group)),
      lines: of(group).filter((l) => l.employerCents),
    }))
    .filter((g) => g.cents !== 0)
    .sort((a, b) => b.cents - a.cents)
  const employer =
    payslip.employerChargesCents ??
    (detailed ? employerGroups.reduce((sum, g) => sum + g.cents, 0) : null)

  return {
    gross: payslip.grossCents,
    contributions,
    groups,
    mutual,
    mealVouchers,
    adjustments,
    tax: payslip.incomeTaxCents,
    taxRate: payslip.incomeTaxRate ? formatRate(payslip.incomeTaxRate) : null,
    paid: payslip.netPaidCents,
    employer,
    employerGroups,
    detailed,
  }
}

/**
 * Where a gross goes, for the month's bar: net paid, contributions (the
 * mutuelle with them), meal vouchers, tax; what is left (an adjustment) in
 * the contributions.
 */
export function barOf(payslip: PayslipFigures) {
  const c = cascadeOf(payslip)
  const resto = Math.max(0, c.mealVouchers)
  const tax = c.tax
  const paid = c.paid
  const contributions = Math.max(0, c.gross - paid - tax - resto)
  return { paid, contributions, resto, tax }
}
