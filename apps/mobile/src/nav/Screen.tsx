import { useScrollToTop } from 'expo-router'
import { useCallback, useId, useRef, useState } from 'react'
import type { ComponentRef, ReactNode, RefObject } from 'react'
import { FlatList, RefreshControl, ScrollView, View } from 'react-native'
import type { FlatListProps } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { barRoom } from '#/ui/TabBar'
import { HeadSlot, HeadUnder } from './head-slot'
import type { HeadPart } from './head-slot'

const EDGE = 20
/** How far under the page's top its rows fade away. */
const FADE = 18

/** The page's rows fade as they pass under its top: no line is drawn. */
function Fade({ color }: { color: string }) {
  const id = useId()
  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: '100%', left: 0, right: 0 }}
    >
      <Svg width="100%" height={FADE}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={FADE} fill={`url(#${id})`} />
      </Svg>
    </View>
  )
}

/**
 * A page with its top held still: the header (`PageHeader`) and what goes
 * with it (`Pinned`) hand themselves over from wherever the page draws them,
 * and stay in sight while the rest scrolls under them.
 */
function Held({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [parts, setParts] = useState<Partial<Record<HeadPart, ReactNode>>>({})
  const put = useCallback(
    (part: HeadPart, node: ReactNode) =>
      setParts((now) => (now[part] === node ? now : { ...now, [part]: node })),
    [],
  )
  const held = Boolean(parts.head ?? parts.under)
  // The header draws the month's keys under its title; a page without a
  // header keeps them on a row of their own.
  const under = parts.head ? null : parts.under
  return (
    <HeadSlot.Provider value={put}>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <View
          style={{
            zIndex: 1,
            gap: 14,
            paddingTop: insets.top + 12,
            paddingHorizontal: EDGE,
            paddingBottom: held ? 10 : 0,
            backgroundColor: theme.background,
          }}
        >
          <HeadUnder.Provider value={parts.under ?? null}>
            {parts.head}
          </HeadUnder.Provider>
          {under}
          {held && <Fade color={theme.background} />}
        </View>
        {children}
      </View>
    </HeadSlot.Provider>
  )
}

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
      // Under the page's top, which holds the room for the status bar.
      paddingTop: FADE,
      paddingBottom: barRoom(insets.bottom) + 28,
    },
    pull: (
      <RefreshControl
        refreshing={pulling}
        tintColor={theme.primary}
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
 * Its header stays in sight while it scrolls.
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
    <Held>
      <ScrollView
        ref={scroll}
        style={style}
        contentContainerStyle={{ ...room, gap: 28 }}
        scrollEnabled={!still}
        refreshControl={pull}
      >
        {children}
      </ScrollView>
    </Held>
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
    <Held>
      <FlatList
        ref={list}
        style={style}
        contentContainerStyle={room}
        refreshControl={pull}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        {...props}
      />
    </Held>
  )
}
