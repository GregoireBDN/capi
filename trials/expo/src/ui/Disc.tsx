import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { ink, pale, useTheme } from '../lib/theme'

/** An icon in its colour on a pale disc of it. */
export function Disc({
  icon: Icon,
  color,
  size = 36,
  base,
  style,
}: {
  icon: LucideIcon
  color: string | null
  size?: number
  /** What it sits on. */
  base?: string
  style?: ViewStyle
}) {
  const theme = useTheme()
  const tone = color ?? theme.muted.slice(0, 7)
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pale(tone, base ?? theme.card, theme),
        },
        style,
      ]}
    >
      <Icon size={size * 0.46} color={ink(tone, theme)} strokeWidth={2} />
    </View>
  )
}
