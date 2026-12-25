import { useScrollToTop } from 'expo-router'
import { useRef, useState } from 'react'
import type { ComponentRef, ReactNode, RefObject } from 'react'
import { FlatList, RefreshControl, ScrollView } from 'react-native'
import type { FlatListProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { barRoom } from '#/ui/TabBar'

const EDGE = 20

/** What every page under the tab bar shares: its room, its pull to read again. */
function usePage(onPull: () => Promise<unknown> = refreshAll) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [pulling, setPulling] = useState(false)
  return {
    style: { flex: 1, backgroundColor: theme.background },
    room: {
      flexGrow: 1,
      padding: EDGE,
      paddingTop: insets.top + 12,
      paddingBottom: barRoom(insets.bottom) + 28,
    },
    pull: (
      <RefreshControl
        refreshing={pulling}
        tintColor={theme.primary}
        progressViewOffset={insets.top}
        onRefresh={() => {
          haptic.key()
          setPulling(true)
          void onPull().finally(() => setPulling(false))
        }}
      />
    ),
  }
}

/**
 * A page under the tab bar: it scrolls behind the bar and ends above it,
 * pulling it down reads everything again, tapping its tab goes to its top.
 */
export function Screen({
  children,
  scroll: given,
  still = false,
  onPull,
}: {
  children: ReactNode
  /** What pulling down does instead of reading everything again. */
  onPull?: () => Promise<unknown>
  /** A row is being dragged: the page stays where it is. */
  still?: boolean
  /** The page's own hold on its scroll, to go to one of its parts. */
  scroll?: RefObject<ComponentRef<typeof ScrollView> | null>
}) {
  const { style, room, pull } = usePage(onPull)
  const own = useRef<ComponentRef<typeof ScrollView>>(null)
  const scroll = given ?? own
  useScrollToTop(scroll)
  return (
    <ScrollView
      ref={scroll}
      style={style}
      contentContainerStyle={{ ...room, gap: 28 }}
      scrollEnabled={!still}
      refreshControl={pull}
    >
      {children}
    </ScrollView>
  )
}

/**
 * The same page for a long list: only the rows in sight are drawn. What
 * heads the list goes in `ListHeaderComponent`.
 */
export function ScreenList<T>(
  props: Omit<
    FlatListProps<T>,
    'style' | 'contentContainerStyle' | 'refreshControl'
  >,
) {
  const { style, room, pull } = usePage()
  const list = useRef<FlatList<T>>(null)
  useScrollToTop(list)
  return (
    <FlatList
      ref={list}
      style={style}
      contentContainerStyle={room}
      refreshControl={pull}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      {...props}
    />
  )
}
