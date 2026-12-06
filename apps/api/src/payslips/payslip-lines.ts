/**
 * What a line of a payslip is about (#842): the pay itself, a family of
 * contributions (the section it is printed under, or its own label for the
 * mutuelle, CSG/CRDS and the employer's reliefs), the meal vouchers, or what
 * else is paid or deducted between the contributions and the net.
 */
export const PAYSLIP_LINE_GROUPS = [
  'pay',
  'health',
  'mutual',
  'retirement',
  'family',
  'unemployment',
  'csg',
  'other_contributions',
  'relief',
  'meal_vouchers',
  'adjustments',
] as const
export type PayslipLineGroup = (typeof PAYSLIP_LINE_GROUPS)[number]

/** Longest label kept for a line. */
export const PAYSLIP_LINE_LABEL_MAX = 120

/** Lines kept per payslip at most. */
export const PAYSLIP_LINES_MAX = 80
