/**
 * Months (`YYYY-MM`) as a year shows them. Naming and moving a month are the
 * rules shared with the web app (`@capi/shared/calendar`).
 */

const SHORT = [
  'Janv',
  'Févr',
  'Mars',
  'Avr',
  'Mai',
  'Juin',
  'Juil',
  'Août',
  'Sept',
  'Oct',
  'Nov',
  'Déc',
]

const indexOf = (month: string) => Number(month.slice(5, 7)) - 1
export const yearOf = (month: string) => Number(month.slice(0, 4))
const written = (year: number, index: number) =>
  `${year}-${String(index + 1).padStart(2, '0')}`

/** « Déc », under a disc or a bar. */
export const monthShort = (month: string) => SHORT[indexOf(month)]

/** The twelve months of a year. */
export const monthsOf = (year: number) =>
  SHORT.map((_, index) => written(year, index))
