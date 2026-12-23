import { amountText } from '@capi/shared/amount-text'
import type { AmountFormat } from '@capi/shared/amount-text'
import { useTheme } from '#/lib/theme'
import { T, TIGHT_TEXT } from './T'
import type { TProps } from './T'

/**
 * The one way an amount is shown: its side, its colour, figures of one width
 * that never break. Money in is green; a loss is told by its « − », never by
 * red (#959).
 */
export function Amount({
  cents,
  sign = 'always',
  whole = false,
  tone = 'auto',
  approximate = false,
  weight = 600,
  style,
  ...props
}: Omit<TProps, 'children' | 'color' | 'tabular'> &
  AmountFormat & {
    /** Integer cents. */
    cents: number
    tone?: 'auto' | 'plain' | 'good' | 'muted'
    /** « ~ » before an estimate. */
    approximate?: boolean
  }) {
  const theme = useTheme()
  const good =
    tone === 'good' || (tone === 'auto' && cents > 0 && sign !== 'none')
  return (
    <T
      tabular
      numberOfLines={1}
      weight={weight}
      maxFontSizeMultiplier={TIGHT_TEXT}
      color={good ? theme.good : tone === 'muted' ? theme.muted : undefined}
      {...props}
      // Never cut: the name beside it gives way.
      style={{ flexShrink: 0, ...style }}
    >
      {approximate ? '~ ' : ''}
      {amountText(cents, { sign, whole })}
    </T>
  )
}
