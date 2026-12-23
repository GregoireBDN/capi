import { View } from 'react-native'
import type { ViewStyle } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from './T'

const SIZE = 20
const MOST = 99

/** How many wait: white on the primary, « 99+ » past 99, nothing at 0. */
export function CountBadge({
  value,
  style,
}: {
  value: number
  style?: ViewStyle
}) {
  const theme = useTheme()
  if (value <= 0) return null
  return (
    <View
      style={[
        {
          height: SIZE,
          minWidth: SIZE,
          borderRadius: SIZE / 2,
          paddingHorizontal: 4.5,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.primary,
        },
        style,
      ]}
    >
      <T
        size={12.5}
        weight={700}
        color={theme.onPrimary}
        allowFontScaling={false}
      >
        {value > MOST ? `${MOST}+` : value}
      </T>
    </View>
  )
}
