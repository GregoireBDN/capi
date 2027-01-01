import { useScrollToTop } from 'expo-router'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ComponentRef, ReactNode, RefObject } from 'react'
import {
  RefreshControl,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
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
import { HIDDEN_AMOUNT } from '@capi/shared/discreet'
import { figureInHead, headFold } from '@capi/shared/head-figure'
import type { HeadFigure, PassedFigure } from '@capi/shared/head-figure'
import { haptic } from '#/lib/haptics'
import { HeadWatchContext } from '#/lib/head-figure'
import { useGiveBack, useKeepPlace, useLeftPlace } from '#/lib/kept-place'
import type { Place } from '#/lib/kept-place'
import { refreshAll } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { barRoom } from '#/ui/TabBar'
import { FieldPlace, LANDS, useFieldFlight } from './FlyingField'
import type { Flight } from './FlyingField'
import { FADE, HEAD, TABS } from './head-places'
import { HeadGround } from './HeadGround'
import { HeadTabs } from './HeadTabs'
import { HeadSlot, HeadStateContext } from './head-slot'
import type { HeadPart } from './head-slot'

const EDGE = 20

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
        // As wide as the tab bar under it (the owner, 2026-12-31).
        paddingHorizontal: 22,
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

/** What a page draws itself with, given by the frame that holds its header. */
interface Frame {
  scrolled: Scrolled
  /** The room the header, then the main key (`Docked`), take over it. */
  top: number
  foot: number
  /** Its header is on its one line. */
  folded: boolean
  /** Where it stood before « Mode discret » drew it anew. */
  left: Place | null
  /** The rows of its list a finger has reached. */
  rows: RefObject<number>
  /** Of its own search field, if it has one. */
  flight: Flight | null
}

/** Drawn anew, the page is measured again once it is back at its place. */
const LOOK_IN = 40
/** Then what its header shows is what the page says, no longer what it said. */
const SURE_IN = 240

/** Where the page is, what its header shows of it. */
function useHead(line: number, field: boolean) {
  const left = useLeftPlace()
  const page = useAnimatedRef<ComponentRef<typeof View>>()
  const moved = useSharedValue(left?.moved ?? 0)
  const farthest = useSharedValue(left?.farthest ?? 0)
  const looks = useSharedValue(0)
  const rows = useRef(left?.rows ?? 0)
  const fold = useDerivedValue(() =>
    headFold({ moved: moved.value, room: ROOM, farthest: farthest.value }),
  )
  const scrolled = useAnimatedScrollHandler((event) => {
    farthest.value = event.contentSize.height - event.layoutMeasurement.height
    moved.value = event.contentOffset.y
  })
  const [folded, setFolded] = useState(
    () => left !== null && headFold({ ...left, room: ROOM }) > 0.5,
  )
  useAnimatedReaction(
    () => fold.value > 0.5,
    (now, before) => {
      if (now !== (before ?? false)) scheduleOnRN(setFolded, now)
    },
  )
  const [passed] = useState(() => new Map<string, PassedFigure>())
  const [figure, setFigure] = useState<HeadFigure | null>(left?.figure ?? null)
  const tell = useCallback(
    (id: string, one: PassedFigure | null) => {
      if (one) passed.set(id, one)
      else passed.delete(id)
      setFigure(figureInHead(passed.values()))
    },
    [passed],
  )
  useEffect(() => {
    if (!left) return
    const look = setTimeout(() => (looks.value += 1), LOOK_IN)
    const sure = setTimeout(
      () => setFigure(figureInHead(passed.values())),
      SURE_IN,
    )
    return () => {
      clearTimeout(look)
      clearTimeout(sure)
    }
  }, [left, looks, passed])
  const stands = useCallback(
    (): Place => ({
      moved: moved.value,
      farthest: farthest.value,
      rows: rows.current,
      // Never in clear once hidden; shown again, the page says it at once.
      figure: figure && {
        name: figure.name,
        leads: figure.leads,
        value: figure.value && HIDDEN_AMOUNT,
      },
    }),
    [moved, farthest, figure],
  )
  useKeepPlace(stands)
  const watch = useMemo(
    () => ({ page, moved, looks, line, tell }),
    [page, moved, looks, line, tell],
  )
  const flight = useFieldFlight(field, moved, farthest)
  const state = { fold, folded, figure, flight }
  return { page, watch, state, scrolled, left, rows }
}

/**
 * A page with its header held at its top (`HeadBar`): whole on the page's
 * own colour, then, as the page moves, one line on a ground of its own the
 * page passes under (#1838). The header and what goes with it (`Pinned`)
 * hand themselves over from wherever the page draws them.
 */
function Held({
  field = false,
  children,
}: {
  /** The page has its own search field, right under its header. */
  field?: boolean
  children: (frame: Frame) => ReactNode
}) {
  const theme = useTheme()
  const { top } = useSafeAreaInsets()
  const [parts, setParts] = useState<Partial<Record<HeadPart, ReactNode>>>({})
  const put = useCallback(
    (part: HeadPart, node: ReactNode) =>
      setParts((now) => (now[part] === node ? now : { ...now, [part]: node })),
    [],
  )
  const { page, watch, state, ...held } = useHead(top + HEAD.line, field)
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
          {children({
            ...held,
            folded: state.folded,
            flight: state.flight,
            // The rows of a group start close under its tabs.
            top: parts.head
              ? top + HEAD.whole + (parts.tabs ? TABS.high + 6 : 0)
              : 0,
            foot: parts.foot ? FOOT.key + FOOT.under : 0,
          })}
          {parts.foot && <Foot>{parts.foot}</Foot>}
          {parts.head && (
            <HeadGround
              fold={state.fold}
              whole={top + HEAD.whole + (parts.tabs ? TABS.room : 0)}
              folded={top + HEAD.line + (parts.tabs ? TABS.folded : 0)}
            >
              <HeadStateContext.Provider
                value={{ ...state, under, main: parts.main ?? null }}
              >
                {parts.head}
              </HeadStateContext.Provider>
              {parts.tabs && <HeadTabs>{parts.tabs}</HeadTabs>}
            </HeadGround>
          )}
        </View>
      </HeadWatchContext.Provider>
    </HeadSlot.Provider>
  )
}

/** A page with a field: how it lives with the keyboard. */
const TYPED = {
  automaticallyAdjustKeyboardInsets: true,
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: 'interactive',
} as const

/** Left half way, the header ends its move by itself, and its field too. */
const settles = (top: number, field = false) =>
  top > 0
    ? { snapToOffsets: [0, ROOM, ...(field ? [LANDS] : [])], snapToEnd: false }
    : {}

/** Drawn there at once, not at the top first. */
const startsAt = (left: Place | null) =>
  left ? { contentOffset: { x: 0, y: left.moved } } : {}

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
  /** The group shown under the header's tabs: another starts at its top. */
  shown?: string
  /** Something is typed on the page itself: its keys answer at the first
   *  tap over the keyboard, which leaves it room. */
  typed?: boolean
  /**
   * The page's own search field, first on it, which becomes the folded
   * header's magnifier (the home's « Demander à Capi », #1869).
   */
  field?: ReactNode
  /** The page's own hold on its scroll, to go to one of its parts. */
  scroll?: RefObject<ComponentRef<typeof ScrollView> | null>
}

export function Screen(props: ScreenProps) {
  return (
    <Held field={props.field !== undefined}>
      {(frame) => <Scrolling {...props} frame={frame} />}
    </Held>
  )
}

function Scrolling({
  children,
  scroll: given,
  still = false,
  fill = false,
  typed = false,
  onPull,
  shown,
  field,
  frame: { scrolled, top, foot, left, folded, flight },
}: ScreenProps & { frame: Frame }) {
  const { style, room, pull } = usePage(top, onPull)
  const own = useRef<ComponentRef<typeof ScrollView>>(null)
  const scroll = given ?? own
  useScrollToTop(scroll)
  const back = useCallback(
    (y: number) => scroll.current?.scrollTo({ y, animated: false }),
    [scroll],
  )
  const givenBack = useGiveBack(left, back)
  const { height } = useWindowDimensions()
  const last = useRef(shown)
  useLayoutEffect(() => {
    if (last.current === shown) return
    last.current = shown
    // The header stays folded: its tabs do not move from under the finger.
    if (folded) scroll.current?.scrollTo({ y: ROOM, animated: false })
  }, [shown, folded, scroll])
  return (
    <Animated.ScrollView
      // Reanimated types this ref as never: it is the scroll view itself.
      ref={scroll as RefObject<never>}
      {...settles(top, flight !== null)}
      {...startsAt(left)}
      {...givenBack}
      onScroll={scrolled}
      scrollEventThrottle={16}
      style={style}
      contentContainerStyle={{
        ...room,
        paddingBottom: room.paddingBottom + foot,
        gap: 28,
        flexGrow: fill ? 1 : 0,
        // A short group keeps the header folded too.
        minHeight: shown && folded ? height + ROOM : undefined,
      }}
      scrollEnabled={!still}
      refreshControl={pull}
      {...(typed ? TYPED : {})}
    >
      {flight && <FieldPlace flight={flight}>{field}</FieldPlace>}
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
  | 'onContentSizeChange'
  | 'onTouchStart'
  | 'CellRendererComponent'
>

export function ScreenList<T>(props: ListProps<T>) {
  return <Held>{(frame) => <Listing {...props} frame={frame} />}</Held>
}

function Listing<T>({
  frame: { scrolled, top, left, rows },
  initialNumToRender = 10,
  ...props
}: ListProps<T> & { frame: Frame }) {
  const { style, room, pull } = usePage(top)
  const list = useRef<FlatList>(null)
  useScrollToTop(list)
  // Down a list drawn anew, every row above has to be there at once.
  const [first] = useState(Math.max(initialNumToRender, left?.rows ?? 0))
  const back = useCallback(
    (offset: number) =>
      list.current?.scrollToOffset({ offset, animated: false }),
    [],
  )
  const givenBack = useGiveBack(left, back)
  const onSeen = useCallback(
    ({
      viewableItems,
    }: {
      viewableItems: Array<{ index?: number | null }>
    }) => {
      rows.current =
        1 + Math.max(0, ...viewableItems.map((it) => it.index ?? 0))
    },
    [rows],
  )
  return (
    <Animated.FlatList
      ref={list}
      {...settles(top)}
      {...startsAt(left)}
      style={style}
      contentContainerStyle={room}
      refreshControl={pull}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      {...props}
      {...givenBack}
      initialNumToRender={first}
      onViewableItemsChanged={onSeen}
      scrollEventThrottle={16}
      onScroll={scrolled}
    />
  )
}
