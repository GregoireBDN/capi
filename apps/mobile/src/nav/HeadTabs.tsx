import type { ReactNode } from 'react'
import { View } from 'react-native'
import { EDGE, TABS } from './head-places'

/**
 * A page's groups under its header's line (Catégories), on the header's own
 * ground: held by its foot, they go up with it as it folds and stay in reach
 * (the owner, 2026-12-31: « Faut que je puisse aller dans les 3 tabs »).
 */
export function HeadTabs({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        position: 'absolute',
        left: EDGE,
        right: EDGE,
        bottom: TABS.room - TABS.high - 2,
        height: TABS.high,
        justifyContent: 'center',
      }}
    >
      {children}
    </View>
  )
}
