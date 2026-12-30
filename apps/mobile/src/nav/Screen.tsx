import { useScrollToTop } from 'expo-router'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { ComponentRef, ReactNode, RefObject } from 'react'
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import type {
  FlatListProps,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native'
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Defs, LinearGradient, Rect, Stop, Svg } from 'react-native-svg'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Glass, liquidGlass } from '#/ui/Glass'
import { barRoom } from '#/ui/TabBar'
import { Name } from '#/ui/Wordmark'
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

/** Past this the header folds; it opens again only at the page's very top. */
const FOLD_AT = 14
const OPEN_AT = 2
/** The folded header's one line. */
const SMALL = 32
const BRAND = 44
const BRAND_SMALL = 36

type Scrolled = (event: NativeSyntheticEvent<NativeScrollEvent>) => void

/** « Capi » and the round keys: the first of the top's two lines, always. */
function Brand({ fold, keys }: { fold: SharedValue<number>; keys: ReactNode }) {
  const row = useAnimatedStyle(() => ({
    height: interpolate(fold.value, [0, 1], [BRAND, BRAND_SMALL]),
    // The eye ends 7px from the capsule's top and end: concentric with its
    // corner (18.5 + 7 ≈ `CAPSULE_ROUND`).
    marginRight: interpolate(fold.value, [0, 1], [0, 7 - CAPSULE_END]),
  }))
  const mark = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(fold.value, [0, 1], [1, 0.86]) }],
  }))
  const side = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(fold.value, [0, 1], [1, 0.84]) }],
  }))
  return (
    <Animated.View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        },
        row,
      ]}
    >
      <Animated.View style={[{ transformOrigin: 'left center' }, mark]}>
        <Name height={32} />
      </Animated.View>
      <Animated.View
        style={[
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            transformOrigin: 'right center',
          },
          side,
        ]}
      >
        {keys}
      </Animated.View>
    </Animated.View>
  )
}

/**
 * The page's header under « Capi »: whole at the page's top, one small
 * line once the page has moved.
 */
function Fold({
  fold,
  folded,
  head,
  small,
}: {
  fold: SharedValue<number>
  folded: boolean
  head: ReactNode
  small: ReactNode
}) {
  const [tall, setTall] = useState(0)
  const box = useAnimatedStyle(() =>
    tall ? { height: interpolate(fold.value, [0, 1], [tall, SMALL]) } : {},
  )
  const whole = useAnimatedStyle(() => ({ opacity: 1 - fold.value }))
  const line = useAnimatedStyle(() => ({ opacity: fold.value }))
  return (
    <Animated.View style={box}>
      <Animated.View
        pointerEvents={folded ? 'none' : 'auto'}
        accessibilityElementsHidden={folded}
        importantForAccessibility={folded ? 'no-hide-descendants' : 'auto'}
        onLayout={(event) => setTall(event.nativeEvent.layout.height)}
        style={whole}
      >
        {head}
      </Animated.View>
      <Animated.View
        pointerEvents={folded ? 'auto' : 'none'}
        accessibilityElementsHidden={!folded}
        importantForAccessibility={folded ? 'auto' : 'no-hide-descendants'}
        style={[
          {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: SMALL,
            justifyContent: 'center',
          },
          line,
        ]}
      >
        {small}
      </Animated.View>
    </Animated.View>
  )
}

/**
 * How far down the screen the folded top reaches: a group whose title
 * passes it hands that title to the top (`Stuck`, `useStuckGroup`).
 */
export function useFoldedTop(): number {
  // The room over the capsule, its own, « Capi », the gap, the small line,
  // the room under it (`Held`, `Capsule`).
  return useSafeAreaInsets().top + 6 + 7 + BRAND_SMALL + 2 + SMALL + 10
}

/** The folded header's capsule: how far from the screen's sides, how round. */
const CAPSULE_EDGE = 10
const CAPSULE_ROUND = 26
const CAPSULE_INSIDE = EDGE - CAPSULE_EDGE + 4
/** From the capsule's end to the month's 26px key: 13 + 13 is its corner. */
const CAPSULE_END = 13

/**
 * The page's top as a capsule of glass (the owner's « Capsule flottante »,
 * 2026-12-27, as the tab bar): nothing behind « Capi » and the header at
 * the page's very top, then a floating capsule once the page has moved,
 * the rows passing under it.
 */
function Capsule({
  fold,
  folded,
  children,
}: {
  fold: SharedValue<number>
  folded: boolean
  children: ReactNode
}) {
  const shape = useAnimatedStyle(() => ({
    marginLeft: interpolate(fold.value, [0, 1], [0, CAPSULE_EDGE]),
    marginRight: interpolate(fold.value, [0, 1], [0, CAPSULE_EDGE]),
    paddingLeft: interpolate(fold.value, [0, 1], [EDGE, CAPSULE_INSIDE]),
    paddingRight: interpolate(fold.value, [0, 1], [EDGE, CAPSULE_END]),
    paddingTop: interpolate(fold.value, [0, 1], [0, 7]),
    paddingBottom: interpolate(fold.value, [0, 1], [10, 10]),
    gap: interpolate(fold.value, [0, 1], [8, 2]),
  }))
  // The iPhone's glass comes whole; the plain one fades in.
  const glass = useAnimatedStyle(() => ({ opacity: fold.value }))
  return (
    <Animated.View style={shape}>
      {liquidGlass() ? (
        folded && <Glass radius={CAPSULE_ROUND} />
      ) : (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, glass]}
        >
          <Glass radius={CAPSULE_ROUND} />
        </Animated.View>
      )}
      {children}
    </Animated.View>
  )
}

/**
 * A page with its top held still, on two lines (the owner, 2026-12-27):
 * « Capi » with the round keys, then the page's header (`PageHeader`),
 * whole at the page's top and folded into one small line once it has
 * moved, in a capsule of glass the page scrolls under. The header and what
 * goes with it (`Pinned`) hand themselves over from wherever the page
 * draws them. `children` get what to do on a scroll and the room the top,
 * then the main key (`Docked`), take over the page.
 */
function Held({
  children,
}: {
  children: (scrolled: Scrolled, top: number, foot: number) => ReactNode
}) {
  const theme = useTheme()
  const insets = useSafeAreaInsets()
  const [parts, setParts] = useState<Partial<Record<HeadPart, ReactNode>>>({})
  const put = useCallback(
    (part: HeadPart, node: ReactNode) =>
      setParts((now) => (now[part] === node ? now : { ...now, [part]: node })),
    [],
  )
  const [moved, setMoved] = useState(false)
  const scrolled = useCallback<Scrolled>((event) => {
    const y = event.nativeEvent.contentOffset.y
    setMoved((now) => (now ? y > OPEN_AT : y > FOLD_AT))
  }, [])
  const folded = moved && Boolean(parts.small)
  const fold = useSharedValue(0)
  useEffect(() => {
    fold.value = withTiming(folded ? 1 : 0, { duration: 200 })
  }, [fold, folded])
  // The room the whole header takes: the page starts under it, and keeps
  // that room when the header folds, so folding moves nothing in the page.
  const [top, setTop] = useState(0)
  const floats = Boolean(parts.head)
  return (
    <HeadSlot.Provider value={put}>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        {!floats && (
          // A page without a header keeps the month's keys on a row.
          <View
            style={{
              zIndex: 1,
              paddingTop: insets.top + 12,
              paddingHorizontal: EDGE,
              paddingBottom: parts.under ? 10 : 0,
              backgroundColor: theme.background,
            }}
          >
            {parts.under}
            {parts.under ? <Fade color={theme.background} /> : null}
          </View>
        )}
        {children(
          scrolled,
          floats ? top : 0,
          parts.foot ? FOOT.key + FOOT.under : 0,
        )}
        {parts.foot && <Foot>{parts.foot}</Foot>}
        {floats && (
          <View
            pointerEvents="box-none"
            onLayout={(event) => {
              if (!folded) setTop(event.nativeEvent.layout.height)
            }}
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              zIndex: 1,
              paddingTop: insets.top + 6,
            }}
          >
            <HeadUnder.Provider value={parts.under ?? null}>
              <Capsule fold={fold} folded={folded}>
                <Brand fold={fold} keys={parts.keys} />
                <Fold
                  fold={fold}
                  folded={folded}
                  head={parts.head}
                  small={parts.small}
                />
                {folded && parts.stuck}
              </Capsule>
            </HeadUnder.Provider>
          </View>
        )}
      </View>
    </HeadSlot.Provider>
  )
}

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
  /** How far the page has scrolled and where its first block starts, for
   *  what follows it (`useStuckGroup`). */
  onMoved?: (y: number, first: number) => void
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
  onMoved,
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
    <ScrollView
      ref={scroll}
      onScroll={(event) => {
        scrolled(event)
        onMoved?.(event.nativeEvent.contentOffset.y, room.paddingTop)
      }}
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
    </ScrollView>
  )
}

/**
 * The same page for a long list: only the rows in sight are drawn. What
 * heads the list goes in `ListHeaderComponent`.
 */
type ListProps<T> = Omit<
  FlatListProps<T>,
  'style' | 'contentContainerStyle' | 'refreshControl'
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
      scrollEventThrottle={16}
      onScroll={(event) => {
        scrolled(event)
        props.onScroll?.(event)
      }}
    />
  )
}
