import { useContext } from 'react'
import { View } from 'react-native'
import type { ViewProps } from 'react-native'
import { SurfaceContext, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'

/** A white card with its one soft shadow, on the page or on a panel. */
export function Card({ style, ...props }: ViewProps) {
  const surface = useContext(SurfaceContext)
  return (
    // On a blue screen a card takes the page's colours back.
    <SurfaceContext.Provider value={surface === 'blue' ? 'page' : surface}>
      <Face {...props} style={style} />
    </SurfaceContext.Provider>
  )
}

/** The card itself, in the colours of what it lies on. */
function Face({ style, children, ...props }: ViewProps) {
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
