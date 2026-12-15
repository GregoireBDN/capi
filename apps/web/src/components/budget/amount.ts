import { maskAmount } from '@capi/ui/lib/discreet'
/**
 * Euro amounts typed by the user, read straight into integer cents: the text
 * is split on the decimal separator and never goes through `parseFloat`.
 */

import { formatUnsignedZero } from '#/lib/money'

const wholeEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})
const exactEuros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
})

/**
 * Compact but exact amount for the meters: `36 €` for a whole euro,
 * `44,59 €` otherwise (rounding would hide a 0,10 € overrun).
 */
export function formatBudgetAmount(cents: number): string {
  return maskAmount(
    formatUnsignedZero(
      cents % 100 === 0 ? wholeEuros : exactEuros,
      cents / 100,
    ),
  )
}

/** Share of a target from which a budget is flagged (same rule as the API). */
export const WARNING_THRESHOLD = 0.8
