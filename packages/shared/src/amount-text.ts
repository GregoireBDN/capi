import { formatCents, formatWholeEuros } from './money'

export interface AmountFormat {
  /**
   * `always`: « +12,50 € » and « −12,50 € ». `negative`: only a minus.
   * `none`: the size alone.
   */
  sign?: 'always' | 'negative' | 'none'
  /** Whole euros; `auto` drops the cents only when there are none. */
  whole?: boolean | 'auto'
}

/**
 * The typographic minus (U+2212), as the money-owed pages write it: as wide
 * as « + » in tabular figures, unlike the hyphen `Intl` prints.
 */
const MINUS = '\u2212'

/** « +12,50 € », « −12,50 € » or « 12,50 € », masked in discreet mode. */
export function amountText(
  cents: number,
  { sign = 'always', whole = false }: AmountFormat = {},
): string {
  const round = whole === true || (whole === 'auto' && cents % 100 === 0)
  const size = (round ? formatWholeEuros : formatCents)(Math.abs(cents))
  // Rounded to zero, an amount has no side.
  const zero = round ? Math.round(Math.abs(cents) / 100) === 0 : cents === 0
  if (sign === 'none' || zero) return size
  // `size` is already masked: a hidden amount carries no sign either.
  if (!/\d/.test(size)) return size
  if (cents < 0) return `${MINUS}${size}`
  return sign === 'always' ? `+${size}` : size
}
