import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'

/**
 * The root of every page shown as a `formSheet`.
 *
 * On iOS, react-native-screens follows the first child of each view down to a
 * scroll view and gives it the sheet's own frame. While the sheet rises that
 * frame starts below the screen, so the content can stay out of sight. The
 * empty view, first in line, ends that search: React's layout is kept.
 */
export function Sheet({ children }: { children: ReactNode }) {
  const theme = useTheme()
  return (
    <View style={{ flex: 1, backgroundColor: theme.panel }}>
      <View collapsable={false} />
      {children}
    </View>
  )
}
