import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { Platform, StyleSheet, View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { useTheme } from '#/lib/theme'

/** Whether the phone draws its own glass (iOS 26). */
export const liquidGlass = () =>
  Platform.OS === 'ios' && isLiquidGlassAvailable()

/** In a browser: the page shows through, blurred. */
const BLUR = { backdropFilter: 'blur(14px) saturate(180%)' } as ViewStyle
/** The card's colour (`#rrggbb`), two thirds there. */
const clear = (color: string) => `${color}a8`

/**
 * The glass of what floats over the page, filling its parent: the folded
 * header's capsule, as the tab bar's. The iPhone's own where it has it;
 * else the card's colour, which a browser lets the page show through.
 */
export function Glass({ radius }: { radius: number }) {
  const theme = useTheme()
  const round = [StyleSheet.absoluteFill, { borderRadius: radius }]
  if (liquidGlass()) return <GlassView style={round} />
  const web = Platform.OS === 'web'
  return (
    <>
      <View style={[round, { boxShadow: theme.floating }]} />
      <View
        style={[
          round,
          { backgroundColor: web ? clear(theme.card) : theme.card },
          web ? BLUR : null,
        ]}
      />
    </>
  )
}
