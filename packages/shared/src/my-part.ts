import { formatBudgetAmount } from './money'

/**
 * « Ma part » of what someone else paid: how many shared the bill, everyone
 * counted. Half of it is the default; past the last one, my part is typed.
 */
export const PEOPLE_MIN = 2
/** Shown at once; the others behind « … ». */
export const PEOPLE_SHOWN = 6
/** Three full rows of six. */
export const PEOPLE_MAX = 19

/** My part is more than the bill. */
export const pastTheBill = (billCents: number) =>
  `Plus que les ${formatBudgetAmount(billCents)} de l’addition`
