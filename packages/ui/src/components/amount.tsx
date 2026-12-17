import * as React from 'react'

import { cn } from '../lib/utils'
import { useDiscreet } from '../lib/discreet'
import { formatEuros, formatWholeEuros } from './chart/format'

/* ============================================================================
 * TYPES
 * ========================================================================= */

/**
 * `auto` (default): money in is green, the rest in the text's colour (a
 * loss is told by its « − », never by red, #959). `plain`: the text's
 * colour. `good`: green. `muted`: grey (a transfer, a settled line).
 */
type AmountTone = 'auto' | 'plain' | 'good' | 'muted'

type AmountProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** Integer **cents**. */
  cents: number
  /**
   * `always` (default): « +12,50 € » and « −12,50 € ». `negative`: only a
   * minus. `none`: the size alone (« 12,50 € » either way).
   */
  sign?: 'always' | 'negative' | 'none'
  tone?: AmountTone
  /**
   * Whole euros (« 1 235 € »), for a dense row or a total; `auto` drops the
   * cents only when there are none (« 30 € », « 12,50 € »).
   */
  whole?: boolean | 'auto'
  /** « ~ » before a variable amount (an estimate). */
  approximate?: boolean
}

/* ============================================================================
 * HELPERS
 * ========================================================================= */

/**
 * The typographic minus (U+2212), as the money-owed pages write it: as wide
 * as « + » in tabular figures, unlike the hyphen `Intl` prints.
 */
const MINUS = '\u2212'

/** « +12,50 € », « −12,50 € » or « 12,50 € », masked in discreet mode. */
function formatAmount(
  cents: number,
  {
    sign = 'always',
    whole = false,
  }: { sign?: AmountProps['sign']; whole?: AmountProps['whole'] } = {},
): string {
  const round = whole === true || (whole === 'auto' && cents % 100 === 0)
  const format = round ? formatWholeEuros : formatEuros
  const size = format(Math.abs(cents))
  const zero = round ? Math.round(cents / 100) === 0 : cents === 0
  if (sign === 'none' || zero) return size
  // `format` already masked it: a hidden amount carries no sign either.
  if (!/\d/.test(size)) return size
  if (cents < 0) return `${MINUS}${size}`
  return sign === 'always' ? `+${size}` : size
}

const TONE: Record<Exclude<AmountTone, 'auto'>, string> = {
  plain: '',
  good: 'text-chart-delta-good',
  muted: 'text-muted-foreground',
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Amount
 * The one way an amount is shown (#1102): its sign, its colour, tabular
 * figures that never break, and discreet mode (#888), which hides it.
 *
 * @example
 * <Amount cents={-1250} />            // −12,50 €
 * <Amount cents={210000} whole />     // +2 100 € in green
 * <Amount cents={4200} sign="none" tone="plain" approximate />  // ~ 42,00 €
 */
function Amount({
  cents,
  sign = 'always',
  tone = 'auto',
  whole = false,
  approximate = false,
  className,
  ...props
}: AmountProps) {
  // Re-renders when discreet mode is switched.
  useDiscreet()
  const text = formatAmount(cents, { sign, whole })
  const resolved =
    tone === 'auto' ? (cents > 0 && sign !== 'none' ? 'good' : 'plain') : tone
  return (
    <span
      data-slot="amount"
      className={cn(
        'font-medium whitespace-nowrap tabular-nums',
        TONE[resolved],
        className,
      )}
      {...props}
    >
      {approximate ? '~ ' : ''}
      {text}
    </span>
  )
}

/* ============================================================================
 * EXPORTS
 * ========================================================================= */

export { Amount, formatAmount, type AmountProps, type AmountTone }
