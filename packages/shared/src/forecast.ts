/**
 * What is left of the forecast outside the API, for the web and the phone
 * app: which accounts it projects, and its alert's threshold as it is typed
 * (Réglages › Notifications). The Prévision page is gone (#1551): the
 * projection (`ForecastDto`) is read by the assistant, the alert and the MCP.
 */

import { signedCents, splitSignedCents } from './amounts'
import type { AmountSign } from './amounts'

/** A bank account fed by bank exports, not archived: one a forecast projects. */
export const isProjectedAccount = (account: {
  type: string
  balanceOnly: boolean
  archivedAt: string | null
}) =>
  (account.type === 'checking' || account.type === 'savings') &&
  !account.balanceOnly &&
  account.archivedAt === null

/** The API's bound: ±1 000 000 000 €. */
export const THRESHOLD_LIMIT = 100_000_000_000

/**
 * The threshold typed unsigned with its sign (#326): « 150 » and `in` →
 * 15000, « 200,50 » and `out` → -20050 (an overdraft allowance). Null when
 * invalid.
 */
export function parseThreshold(
  amount: string,
  sign: AmountSign,
): number | null {
  const cents = signedCents(amount, sign)
  if (cents === null || Math.abs(cents) > THRESHOLD_LIMIT) return null
  return cents
}

/** The threshold as the field shows it: unsigned, with its sign. */
export const thresholdToInput = (cents: number) => splitSignedCents(cents)

export const THRESHOLD_ERROR = 'Montant invalide (ex. 200 ou 150,50)'
