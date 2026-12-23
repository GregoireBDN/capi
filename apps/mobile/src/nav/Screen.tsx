import { useScrollToTop } from 'expo-router'
import { useRef, useState } from 'react'
import type { ComponentRef, ReactNode } from 'react'
import { RefreshControl, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { barRoom } from '#/ui/TabBar'

/**
 * A page under the tab bar: it scrolls behind the bar and ends above it,
 * pulling it down reads everything again, tapping its tab goes to its top.
 */
export function Screen({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  useScrollToTop(scroll)
  const [pulling, setPulling] = useState(false)
  return (
    <ScrollView
      ref={scroll}
      style={{ flex: 1, backgroundColor: theme.background }}
      contentContainerStyle={{
        flexGrow: 1,
        padding: 20,
        paddingTop: insets.top + 12,
        paddingBottom: barRoom(insets.bottom) + 28,
        gap: 28,
      }}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor={theme.primary}
          progressViewOffset={insets.top}
          onRefresh={() => {
            haptic.key()
            setPulling(true)
            void refreshAll().finally(() => setPulling(false))
          }}
        />
      }
    >
      {children}
    </ScrollView>
  )
}
