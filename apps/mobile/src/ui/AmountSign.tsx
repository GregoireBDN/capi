import type { MoneyDirection } from '@capi/shared/manual-entry'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T, TIGHT_TEXT } from './T'

/** The sign before an amount typed by hand, a tap for the other one. */
export function AmountSign({
  direction,
  fixed = false,
  size,
  weight = 700,
  color,
  against = false,
  onToggle,
}: {
  direction: MoneyDirection
  /** Never changed: what someone else paid is always an expense. */
  fixed?: boolean
  size: number
  weight?: 700 | 'figure'
  color: string
  /** Right against the figure after it, its room for a finger before it. */
  against?: boolean
  onToggle: () => void
}) {
  const theme = useTheme()
  const coming = direction === 'in'
  const sign = (
    <T
      size={size}
      weight={weight}
      color={coming ? theme.good : color}
      maxFontSizeMultiplier={weight === 'figure' ? TIGHT_TEXT : undefined}
    >
      {coming ? '+' : '−'}
    </T>
  )
  if (fixed) return sign
  return (
    <Press
      sink={0.85}
      hitSlop={6}
      accessibilityLabel={
        coming
          ? 'Entrée d’argent, changer de signe'
          : 'Sortie d’argent, changer de signe'
      }
      onPress={() => {
        haptic.choice()
        onToggle()
      }}
      style={{
        minWidth: 44,
        minHeight: 44,
        alignItems: against ? 'flex-end' : 'center',
        justifyContent: 'center',
      }}
    >
      {sign}
    </Press>
  )
}
