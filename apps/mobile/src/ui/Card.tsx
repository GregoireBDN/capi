import { useContext } from 'react'
import { View } from 'react-native'
import type { ViewProps } from 'react-native'
import { SurfaceContext, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'

/** A white card with its one soft shadow, on the page or on a panel. */
export function Card({ style, children, ...props }: ViewProps) {
  const theme = useTheme()
  const surface = useContext(SurfaceContext)
  return (
    <View
      {...props}
      style={[
        {
          borderRadius: radii.card,
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        },
        style,
      ]}
    >
      <SurfaceContext.Provider
        value={surface === 'page' ? 'page' : 'panelCard'}
      >
        {children}
      </SurfaceContext.Provider>
    </View>
  )
}
