import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { flagFill } from '#/lib/flag'
import { ink, mix, useTheme } from '#/lib/theme'
import { MeterBackdrop } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const RADIUS = 30

/**
 * A card of its own filled from the left in its colour, as far as `value`
 * of `max`: a budget by what is left, an envelope by what it holds. Its icon
 * on a white disc, its name on one line, a figure at the end.
 */
export function FilledRow({
  icon: Icon,
  color,
  name,
  label,
  fill,
  onPress,
  children,
}: {
  icon: LucideIcon
  color: string
  name: string
  /** The whole row for VoiceOver, with what a tap does. */
  label: string
  /** No fill without one. */
  fill?: { value: number; max: number; color?: string }
  onPress: () => void
  /** The figure, and what goes with it. */
  children: ReactNode
}) {
  const theme = useTheme()
  return (
    <Press
      sink={0.975}
      onPress={onPress}
      accessibilityLabel={label}
      style={{
        minHeight: 65,
        borderRadius: RADIUS,
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: RADIUS,
          overflow: 'hidden',
          flexDirection: 'row',
          alignItems: 'center',
          gap: 11,
          paddingLeft: 11,
          paddingRight: 19,
        }}
      >
        {/* It glides to its new level after an expense. */}
        {fill && (
          <MeterBackdrop
            radius={RADIUS}
            value={fill.value}
            max={fill.max}
            color={fill.color ?? color}
          />
        )}
        <View
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: fill ? theme.card : mix(color, theme.card, 0.12),
          }}
        >
          {flagFill(Icon, 32) ?? <Icon size={17} color={ink(color, theme)} />}
        </View>
        <T weight={600} numberOfLines={1} style={{ flex: 1 }}>
          {name}
        </T>
        {children}
      </View>
    </Press>
  )
}
