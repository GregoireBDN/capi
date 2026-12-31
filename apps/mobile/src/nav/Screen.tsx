import { useScrollToTop } from 'expo-router'
import { useCallback, useId, useMemo, useRef, useState } from 'react'
import type { ComponentRef, ReactNode, RefObject } from 'react'
import { RefreshControl, StyleSheet, View } from 'react-native'
import type { FlatList, FlatListProps, ScrollView } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { scheduleOnRN } from 'react-native-worklets'
import { figureInHead, headFold } from '@capi/shared/head-figure'
import type { PassedFigure } from '@capi/shared/head-figure'
import { haptic } from '#/lib/haptics'
import { HeadWatchContext } from '#/lib/head-figure'
import { refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { barRoom } from '#/ui/TabBar'
import { HEAD } from './head-places'
import { HeadGround } from './HeadGround'
import { HeadSlot, HeadStateContext } from './head-slot'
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

/** The main key's height and the room over it, where the rows fade away. */
const FOOT = { key: 54, fade: 30, under: 12 }

/** The page's main key (`Docked`) above the tab bar, the rows fading under it. */
function Foot({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const id = useId()
  const bar = barRoom(useSafeAreaInsets().bottom)
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingTop: FOOT.fade,
        paddingHorizontal: EDGE,
        paddingBottom: bar + FOOT.under,
      }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={theme.background} stopOpacity={0} />
              <Stop offset="0.4" stopColor={theme.background} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id})`} />
        </Svg>
      </View>
      {children}
    </View>
  )
}

/** What the header loses from whole to its one line. */
const ROOM = HEAD.whole - HEAD.line

type Scrolled = ReturnType<typeof useAnimatedScrollHandler>

/** Where the page is, what its header shows of it. */
function useHead(line: number) {
  const page = useAnimatedRef<ComponentRef<typeof View>>()
  const moved = useSharedValue(0)
  const farthest = useSharedValue(0)
  const fold = useDerivedValue(() =>
    headFold({ moved: moved.value, room: ROOM, farthest: farthest.value }),
  )
  const scrolled = useAnimatedScrollHandler((event) => {
    farthest.value = event.contentSize.height - event.layoutMeasurement.height
    moved.value = event.contentOffset.y
  })
  const [folded, setFolded] = useState(false)
  useAnimatedReaction(
    () => fold.value > 0.5,
    (now, before) => {
      if (now !== (before ?? false)) scheduleOnRN(setFolded, now)
    },
  )
  const [passed] = useState(() => new Map<string, PassedFigure>())
  const [figure, setFigure] = useState<PassedFigure | null>(null)
  const tell = useCallback(
    (id: string, one: PassedFigure | null) => {
      if (one) passed.set(id, one)
      else passed.delete(id)
      setFigure(figureInHead(passed.values()))
    },
    [passed],
  )
  const watch = useMemo(
    () => ({ page, moved, line, tell }),
    [page, moved, line, tell],
  )
  return { page, scrolled, watch, state: { fold, folded, figure } }
}

/**
 * A page with its header held at its top (`HeadBar`): whole on the page's
 * own colour, then, as the page moves, one line on a ground of its own the
 * page passes under (#1838). The header and what goes with it (`Pinned`)
 * hand themselves over from wherever the page draws them. `children` get
 * what to do on a scroll and the room the header, then the main key
 * (`Docked`), take over the page.
 */
function Held({
  children,
}: {
  children: (scrolled: Scrolled, top: number, foot: number) => ReactNode
}) {
  const theme = useTheme()
  const { top } = useSafeAreaInsets()
  const [parts, setParts] = useState<Partial<Record<HeadPart, ReactNode>>>({})
  const put = useCallback(
    (part: HeadPart, node: ReactNode) =>
      setParts((now) => (now[part] === node ? now : { ...now, [part]: node })),
    [],
  )
  const { page, scrolled, watch, state } = useHead(top + HEAD.line)
  const under = parts.under ?? null
  return (
    <HeadSlot.Provider value={put}>
      <HeadWatchContext.Provider value={watch}>
        <View
          ref={page}
          collapsable={false}
          style={{ flex: 1, backgroundColor: theme.background }}
        >
          {!parts.head && (
            // A page without a header keeps the month's keys on a row.
            <View
              style={{
                zIndex: 1,
                paddingTop: top + 12,
                paddingHorizontal: EDGE,
                paddingBottom: under ? 10 : 0,
                backgroundColor: theme.background,
              }}
            >
              {under}
              {under ? <Fade color={theme.background} /> : null}
            </View>
          )}
          {children(
            scrolled,
            parts.head ? top + HEAD.whole : 0,
            parts.foot ? FOOT.key + FOOT.under : 0,
          )}
          {parts.foot && <Foot>{parts.foot}</Foot>}
          {parts.head && (
            <HeadGround
              fold={state.fold}
              whole={top + HEAD.whole}
              folded={top + HEAD.line}
            >
              <HeadStateContext.Provider value={{ ...state, under }}>
                {parts.head}
              </HeadStateContext.Provider>
            </HeadGround>
          )}
        </View>
      </HeadWatchContext.Provider>
    </HeadSlot.Provider>
  )
}

/** Left half way, the header ends its move by itself. */
const settles = (top: number) =>
  top > 0 ? { snapToOffsets: [0, ROOM], snapToEnd: false } : {}

/** What every page under the tab bar shares: its room, its pull to read again. */
function usePage(top: number, onPull: () => Promise<unknown> = refreshAll) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [pulling, setPulling] = useState(false)
  return {
    style: { flex: 1, backgroundColor: theme.background },
    room: {
      flexGrow: 1,
      padding: EDGE,
      // Under the page's top, which holds the room for the status bar.
      paddingTop: FADE + top,
      paddingBottom: barRoom(insets.bottom) + 28,
    },
    pull: (
      <RefreshControl
        refreshing={pulling}
        progressViewOffset={top}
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
type ScreenProps = {
  children: ReactNode
  /** What pulling down does instead of reading everything again. */
  onPull?: () => Promise<unknown>
  /** A row is being dragged: the page stays where it is. */
  still?: boolean
  /** The page is at least as tall as the screen: its last block can sit
   *  at the bottom. */
  fill?: boolean
  /** The page's own hold on its scroll, to go to one of its parts. */
  scroll?: RefObject<ComponentRef<typeof ScrollView> | null>
}

export function Screen(props: ScreenProps) {
  return (
    <Held>
      {(scrolled, top, foot) => (
        <Scrolling {...props} scrolled={scrolled} top={top} foot={foot} />
      )}
    </Held>
  )
}

function Scrolling({
  children,
  scroll: given,
  still = false,
  fill = false,
  onPull,
  scrolled,
  top,
  foot,
}: ScreenProps & { scrolled: Scrolled; top: number; foot: number }) {
  const { style, room, pull } = usePage(top, onPull)
  const own = useRef<ComponentRef<typeof ScrollView>>(null)
  const scroll = given ?? own
  useScrollToTop(scroll)
  return (
    <Animated.ScrollView
      // Reanimated types this ref as never: it is the scroll view itself.
      ref={scroll as RefObject<never>}
      {...settles(top)}
      onScroll={scrolled}
      scrollEventThrottle={16}
      style={style}
      contentContainerStyle={{
        ...room,
        paddingBottom: room.paddingBottom + foot,
        gap: 28,
        flexGrow: fill ? 1 : 0,
      }}
      scrollEnabled={!still}
      refreshControl={pull}
    >
      {children}
    </Animated.ScrollView>
  )
}

/**
 * The same page for a long list: only the rows in sight are drawn. What
 * heads the list goes in `ListHeaderComponent`.
 */
type ListProps<T> = Omit<
  FlatListProps<T>,
  | 'style'
  | 'contentContainerStyle'
  | 'refreshControl'
  | 'onScroll'
  | 'CellRendererComponent'
>

export function ScreenList<T>(props: ListProps<T>) {
  return (
    <Held>
      {(scrolled, top) => <Listing {...props} scrolled={scrolled} top={top} />}
    </Held>
  )
}

function Listing<T>({
  scrolled,
  top,
  ...props
}: ListProps<T> & { scrolled: Scrolled; top: number }) {
  const { style, room, pull } = usePage(top)
  const list = useRef<FlatList>(null)
  useScrollToTop(list)
  return (
    <Animated.FlatList
      ref={list}
      {...settles(top)}
      style={style}
      contentContainerStyle={room}
      refreshControl={pull}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      {...props}
      scrollEventThrottle={16}
      onScroll={scrolled}
    />
  )
}
