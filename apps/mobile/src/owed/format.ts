import { amountText } from '@capi/shared/amount-text'

/** « 10 € », « 12,50 € »: no « ,00 » beside a name. */
export const shortCents = (cents: number) =>
  amountText(cents, { sign: 'none', whole: 'auto' })

/** « +12,50 € », « −56 € »: the sign always written. */
export const signedCents = (cents: number) =>
  amountText(cents, { whole: 'auto' })

/** « 12,50 € », « −56 € »: a minus only. */
export const minusCents = (cents: number) =>
  amountText(cents, { sign: 'negative', whole: 'auto' })
