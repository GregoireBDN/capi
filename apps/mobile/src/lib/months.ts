/** Calendar months as `YYYY-MM`, never shifted through a time zone. */

const NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
]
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
const YEAR_MONTHS = 12

const indexOf = (month: string) => Number(month.slice(5, 7)) - 1
export const yearOf = (month: string) => Number(month.slice(0, 4))
const written = (year: number, index: number) =>
  `${year}-${String(index + 1).padStart(2, '0')}`

export function shiftMonth(month: string, by: number): string {
  const total = yearOf(month) * YEAR_MONTHS + indexOf(month) + by
  return written(Math.floor(total / YEAR_MONTHS), total % YEAR_MONTHS)
}

/** « Décembre 2026 ». */
export const monthName = (month: string) =>
  `${NAMES[indexOf(month)]} ${month.slice(0, 4)}`
/** « Déc », under a disc or a bar. */
export const monthShort = (month: string) => SHORT[indexOf(month)]

/** The twelve months of a year. */
export const monthsOf = (year: number) =>
  SHORT.map((_, index) => written(year, index))
