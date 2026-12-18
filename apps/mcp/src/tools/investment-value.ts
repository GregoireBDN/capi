import type { InvestmentAccountSummaryDto } from '../api/types.js'
import { euros, frenchDate } from '../format.js'

/**
 * An account's latest value with its day: « dernière valeur … (il y a n j) »,
 * or, for a month end with no statement (#939), « valeur estimée … », never
 * presented as a statement.
 */
export function valueText(
  row: Pick<
    InvestmentAccountSummaryDto,
    'valueCents' | 'valueDate' | 'valueEstimated' | 'daysSinceLatest'
  > & { valueCents: number; valueDate: string },
): string {
  const day = `${euros(row.valueCents)} au ${frenchDate(row.valueDate)}`
  if (row.valueEstimated) {
    return `valeur estimée ${day} (aucun relevé depuis, estimée d'après la dernière valeur)`
  }
  const age =
    row.daysSinceLatest === null ? '' : ` (il y a ${row.daysSinceLatest} j)`
  return `dernière valeur ${day}${age}`
}
