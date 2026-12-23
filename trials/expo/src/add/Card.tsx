import { View } from 'react-native'
import type { ViewProps } from 'react-native'
import { useTheme } from '../lib/theme'

/** A white card on the pale blue panel. */
export function Card({ style, ...props }: ViewProps) {
  const theme = useTheme()
  return (
    <View
      {...props}
      style={[
        {
          borderRadius: 26,
          backgroundColor: theme.panelCard,
          boxShadow: theme.shadow,
        },
        style,
      ]}
    />
  )
}
