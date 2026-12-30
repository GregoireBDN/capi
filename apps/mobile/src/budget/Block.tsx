import { ArrowUp } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { FigureBar as Bar } from '@capi/shared/figure-bar'
import { FigureBar } from '#/amount/FigureBar'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const RADIUS = 30

/** The tall bar of a row and the colour that fills it. */
interface BlockBar {
  bar: Bar
  color: string
}

/**
 * One line of the budget as a white block of its own (the owner's « A · Barre
 * sous le nom », 2026-12-15, then « Barre avec les montants », 2026-12-30,
 * #1814): its icon, its name and its target, a tall bar in its colour under
 * them that carries what is paid and what is left, then what belongs to it. The whole block opens it.
 */
export function Block({
  icon,
  color,
  name,
  aside,
  end,
  bar,
  label,
  onPress,
  children,
}: {
  icon: LucideIcon
  color: string | null
  name: string
  /** Right after the name: a small mark. */
  aside?: ReactNode
  /** The figure, at the end of the name's line. */
  end: ReactNode
  /** The row's bar with its amounts, or another one (a `SplitBar`). */
  bar: ReactNode | BlockBar
  /** The whole block for VoiceOver, with what a tap does. */
  label: string
  onPress?: () => void
  children?: ReactNode
}) {
  const drawn =
    bar && typeof bar === 'object' && 'bar' in bar ? (
      <FigureBar size="row" {...bar} />
    ) : (
      bar
    )
  const body = (
    <View style={{ gap: 10, paddingVertical: 13, paddingHorizontal: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Disc icon={icon} color={color} />
        <View style={{ flex: 1, gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <T weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>
              {name}
            </T>
            {aside}
            <View style={{ flex: 1 }} />
            {end}
          </View>
          {drawn}
        </View>
      </View>
      {children}
    </View>
  )
  return (
    <Card style={{ borderRadius: RADIUS }}>
      {onPress ? (
        <Press sink={0.98} accessibilityLabel={label} onPress={onPress}>
          {body}
        </Press>
      ) : (
        <View accessible accessibilityLabel={label}>
          {body}
        </View>
      )}
    </Card>
  )
}

/** « 22 € / 50 € »: what is left, then the target in small. */
export function LeftOf({
  left,
  of,
  wide,
}: {
  left: string
  of: string
  /** Room for the target: a narrow phone shows what is left alone. */
  wide: boolean
}) {
  const theme = useTheme()
  return (
    <T tabular numberOfLines={1} style={{ flexShrink: 0 }}>
      <T weight={700} tabular>
        {left}
      </T>
      {wide && (
        <T size={15.5} tabular color={theme.muted}>
          {' / '}
          {of}
        </T>
      )}
    </T>
  )
}

/** A row's target, alone beside its name: the bar says the rest. */
export function Target({ amount }: { amount: string }) {
  const theme = useTheme()
  return (
    <T
      size={17}
      weight={600}
      tabular
      color={theme.muted}
      numberOfLines={1}
      style={{ flexShrink: 0 }}
    >
      {amount}
    </T>
  )
}

/** « ↑ 3 € »: over its target, in amber, never red (#959). */
export function Over({ amount }: { amount: string }) {
  const theme = useTheme()
  return (
    <View
      style={{
        flexShrink: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        paddingHorizontal: 9,
        paddingVertical: 2,
        borderRadius: 99,
        backgroundColor: mix(theme.over, theme.card, theme.dark ? 0.3 : 0.22),
      }}
    >
      <ArrowUp size={14} color={theme.foreground} strokeWidth={3} />
      <T size={17} weight={700} tabular>
        {amount}
      </T>
    </View>
  )
}
