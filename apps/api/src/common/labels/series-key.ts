import { normalizeLabel } from './label'

/**
 * Keys of a recurring series, shared by the domains that match a
 * transaction with a recurring item (recurring, transactions, owed): pure
 * functions, kept here so none of them imports another for it (#1150).
 */

/** The key of a series: its account, direction and merchant. */
export function seriesKey(
  accountId: string,
  merchantKey: string,
  direction: 'debit' | 'credit',
): string {
  return `${accountId}|${direction}|${merchantKey}`
}

/**
 * Payment intermediaries (#773): every charge through them carries their
 * name, whatever was bought (a monthly subscription and one-off purchases
 * alike). Their series are split by amount, so a fixed price charged every
 * month stands out as its own series. Apple is one (#1832): iCloud+, an
 * app and the developer programme all read `APPLE.COM/BILL`.
 */
export const INTERMEDIARY_MERCHANT_KEYS: ReadonlySet<string> = new Set([
  'APPLE',
  'PAYPAL',
])

/** The amount part of an intermediary's series key: « 14,99 ». */
export function amountTag(amountCents: number): string {
  const cents = Math.abs(amountCents)
  return `${Math.trunc(cents / 100)},${String(cents % 100).padStart(2, '0')}`
}

/**
 * The merchant key of the series a transaction belongs to: its label's
 * (`normalizeLabel`), plus its amount for a payment intermediary (#773,
 * « PAYPAL 14,99 »). Every place that matches a transaction with a recurring
 * item goes through it. Null without a merchant.
 */
export function seriesMerchantKey(
  rawLabel: string,
  amountCents: number,
): string | null {
  const { merchantKey } = normalizeLabel(rawLabel, amountCents)
  if (!merchantKey) return null
  return INTERMEDIARY_MERCHANT_KEYS.has(merchantKey)
    ? intermediaryKey(merchantKey, amountCents)
    : merchantKey
}

/** An intermediary's series key at one price: « PAYPAL 14,99 ». */
export function intermediaryKey(base: string, amountCents: number): string {
  return `${base} ${amountTag(amountCents)}`
}
