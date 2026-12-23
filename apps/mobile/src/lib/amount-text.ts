import { exactEuros, wholeEuros } from './money'

export interface AmountFormat {
  /**
   * `always`: « +12,50 € » and « −12,50 € ». `negative`: only a minus.
   * `none`: the size alone.
   */
  sign?: 'always' | 'negative' | 'none'
  /** Whole euros; `auto` drops the cents only when there are none. */
  whole?: boolean | 'auto'
}

/** An amount as `@capi/ui`'s `formatAmount` writes it. */
export function amountText(
  cents: number,
  { sign = 'always', whole = false }: AmountFormat = {},
): string {
  const round = whole === true || (whole === 'auto' && cents % 100 === 0)
  const size = (round ? wholeEuros : exactEuros)(Math.abs(cents))
  // Rounded to zero, an amount has no side.
  const zero = round ? Math.round(Math.abs(cents) / 100) === 0 : cents === 0
  if (sign === 'none' || zero) return size
  if (cents < 0) return `−${size}`
  return sign === 'always' ? `+${size}` : size
}
