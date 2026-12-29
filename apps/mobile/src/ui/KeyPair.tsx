import { Children } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'

const NARROW = 360

/** Whether two keys fit side by side on this phone. */
export const usePairFits = () => useWindowDimensions().width > NARROW

/**
 * Two keys of a panel's foot, « Archiver » and « Supprimer »: half the line
 * each, one under the other on a small phone.
 */
export function KeyPair({ children }: { children: ReactNode }) {
  const row = usePairFits()
  return (
    <View style={{ gap: 8, flexDirection: row ? 'row' : 'column' }}>
      {Children.map(
        children,
        (key) =>
          key && <View style={row ? { flex: 1 } : undefined}>{key}</View>,
      )}
    </View>
  )
}
