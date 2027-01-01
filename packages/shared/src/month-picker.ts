/**
 * What the month picker offers under its months, one rule for the web and
 * the app (#1542): the month under way, or the last one of a page that stops
 * before it, then the month the data stops in when that is earlier (the
 * first days of a month, before its statement).
 */

import { formatShortMonth } from './calendar'

/** « Nov. 2026 », beside the folded title of the narrowest phones. */
export function shortMonthTitle(month: string): string {
  const text = formatShortMonth(month)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export interface MonthShortcut {
  label: string
  month: string
}

export function monthShortcuts({
  max,
  current,
  dataMonth,
}: {
  /** The latest month that can be picked. */
  max: string
  /** The month of today. */
  current: string
  /** The month the page's data stops in, when it says so. */
  dataMonth?: string
}): MonthShortcut[] {
  // Months to come are offered too (a budget's « À partir de », #1265).
  if (max > current) return [{ label: 'Ce mois', month: current }]
  const shortcuts = [
    { label: max === current ? 'Ce mois' : 'Dernier mois', month: max },
  ]
  if (dataMonth !== undefined && dataMonth < max)
    shortcuts.push({ label: 'Dernières données', month: dataMonth })
  return shortcuts
}

/**
 * « Salaire »'s picker: the months with a payslip, not those with a bank
 * row. Only the year shown is read, so the months of the other years with
 * payslips are not said to be empty.
 */
export function payslipMonths({
  year,
  years,
  payslips,
}: {
  year: number | null
  /** The years with payslips, newest first. */
  years: readonly number[]
  /** The year's, newest first. */
  payslips: readonly { payMonth: string }[]
}): { withData: ReadonlySet<string>; dataMonth?: string } {
  const others = years
    .filter((one) => one !== year)
    .flatMap((one) =>
      Array.from(
        { length: 12 },
        (_, index) => `${one}-${String(index + 1).padStart(2, '0')}`,
      ),
    )
  return {
    withData: new Set([...payslips.map((one) => one.payMonth), ...others]),
    dataMonth: year === years[0] ? payslips[0]?.payMonth : undefined,
  }
}
