import { router } from 'expo-router'
import type { Href } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { headWords } from '@capi/shared/head-figure'
import type { HeadFigure } from '@capi/shared/head-figure'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { Name } from '#/ui/Wordmark'
import { HeadStateContext } from './head-slot'
import type { HeadState } from './head-slot'
import {
  EDGE,
  GAP,
  KEY,
  MIDDLE,
  NARROW,
  SLIDE,
  SMALL_KEYS,
  SMALL_TILE,
  TILE,
  during,
  unread,
} from './head-places'
import {
  DiscreetKey,
  HeadDisc,
  SearchKey,
  SettingsKey,
  useHasSettingsKey,
} from './HeadKeys'
import { LineWords, Title, WholeWords } from './HeadTitle'

const FIGURE = { size: 27, narrow: 23, line: 38 }
export type HeadBack = {
  label: string
  href: Href
  /** Instead of the address: Réglages goes back to the page left for it. */
  go?: () => void
}
export type HeadGroup = { tabs: ReactNode; end: ReactNode }

export interface HeadBarProps {
  title: string
  /** The page's tile or picture, 54 high. */
  tile: ReactNode
  /** Under the big title, without a month. */
  subtitle?: string
  /** Under the small one, when nothing better is known. */
  words?: string
  group?: HeadGroup
  back?: HeadBack
  search: boolean
  /** The page's own field, which takes the title's place on the line. */
  field?: ReactNode
}

/**
 * The page's header in its frame (« Le chiffre te suit », the owner's
 * choice, 2026-12-31, #1838): « Capi » and the round keys, then the tile,
 * the title and its month. As the page moves every piece goes to its place
 * on one line, and what the page answers joins it: its big figure, or the
 * day being read and its total. The eye and the wheel alone stay beside it.
 */
export function HeadBar(props: HeadBarProps) {
  const state = useContext(HeadStateContext)
  return state && <Bar {...props} {...state} />
}

/** What the folded line says: its few words, and the page's figure. */
function sayings({
  group,
  field,
  words,
  under,
  passed,
}: Pick<HeadBarProps, 'group' | 'field' | 'words'> & {
  under: ReactNode
  passed: HeadFigure | null
}) {
  // What the group offers keeps the figure's place, the field the line's.
  const figure = group || field ? null : passed
  const said = headWords({
    figure,
    month: Boolean(under),
    words,
  })
  return { said, value: figure?.value }
}

function Bar({
  title,
  tile,
  subtitle,
  words,
  group,
  back,
  search,
  field,
  fold,
  folded,
  figure: passed,
  joined,
  under,
}: HeadBarProps & HeadState) {
  const { width } = useWindowDimensions()
  const { settings, kept, searchStays } = useLineKeys(search)
  const [side, setSide] = useState(TILE)
  const [end, setEnd] = useState(0)
  const [drawn, setDrawn] = useState(0)
  const { said, value } = sayings({ group, field, words, under, passed })
  const taken = group ? end * SMALL_KEYS : value ? drawn : 0
  const from = EDGE + (tile ? SMALL_TILE + GAP : 0)
  return (
    <>
      <Brand fold={fold} />
      <Keys
        fold={fold}
        search={search}
        settings={settings}
        searchLeaves={folded && (taken > 0 || !searchStays)}
      />
      <Tile fold={fold} side={side} back={back} onSide={setSide}>
        {tile}
      </Tile>
      <Title
        fold={fold}
        folded={folded}
        from={EDGE + (tile ? side + 16 : 0)}
        to={from}
        room={width - from - GAP - endOfLine(taken, kept, searchStays)}
        endRoom={group ? end + GAP : 0}
        tall={Boolean(under || subtitle)}
        two={said !== null || Boolean(under)}
        title={title}
        gone={joined}
        whole={<WholeWords under={under} subtitle={subtitle} />}
        line={<LineWords said={said} under={under} narrow={width < NARROW} />}
      />
      {group && (
        <End fold={fold} kept={kept} onWidth={setEnd}>
          {group.end}
        </End>
      )}
      <Field
        fold={fold}
        here={folded && joined}
        from={from}
        to={endOfLine(0, kept, false) + GAP}
      >
        {field}
      </Field>
      <Figure
        fold={fold}
        value={folded && value ? value : null}
        most={width * 0.42}
        kept={kept}
        onWidth={setDrawn}
      />
    </>
  )
}

/** The folded line's keys: the eye and the wheel never leave. */
function useLineKeys(search: boolean) {
  const { width } = useWindowDimensions()
  const settings = useHasSettingsKey()
  return {
    settings,
    /** What the eye and the wheel take. */
    kept: (settings ? 2 * KEY + GAP : KEY) * SMALL_KEYS,
    // The narrowest phones: the title has no room beside three keys.
    searchStays: search && !(settings && width < NARROW),
  }
}

/** What the folded line ends with: the edge, the keys, what is before them. */
function endOfLine(taken: number, keys: number, search: boolean): number {
  if (taken > 0) return EDGE + keys + GAP + taken
  return EDGE + keys + (search ? (KEY + GAP) * SMALL_KEYS : 0)
}

/** « Capi » leaves by the top as the title takes its line. */
function Brand({ fold }: { fold: SharedValue<number> }) {
  const top = useSafeAreaInsets().top
  const style = useAnimatedStyle(() => ({
    opacity: during(fold.value, [0, 0.45], [1, 0]),
    transform: [{ translateY: -18 * fold.value }],
  }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', left: EDGE, top: top + 12 }, style]}
    >
      <Name height={32} />
    </Animated.View>
  )
}

/** A key that leaves: out of sight, out of reach, out of what is read. */
function Leaving({ gone, children }: { gone: boolean; children: ReactNode }) {
  const seen = useSharedValue(gone ? 0 : 1)
  useEffect(() => {
    seen.value = withTiming(gone ? 0 : 1, { duration: 200 })
  }, [seen, gone])
  const style = useAnimatedStyle(() => ({ opacity: seen.value }))
  return (
    <Animated.View
      pointerEvents={gone ? 'none' : 'auto'}
      accessibilityElementsHidden={gone}
      importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
      style={style}
    >
      {children}
    </Animated.View>
  )
}

function Keys({
  fold,
  search,
  settings,
  searchLeaves,
}: {
  fold: SharedValue<number>
  search: boolean
  settings: boolean
  /** Folded, beside the figure or on the narrowest phones: no room for it. */
  searchLeaves: boolean
}) {
  const top = useSafeAreaInsets().top
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: during(fold.value, [0, 1], [1, SMALL_KEYS]) }],
  }))
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        {
          position: 'absolute',
          right: EDGE,
          top: top + MIDDLE.line - KEY / 2,
          flexDirection: 'row',
          gap: GAP,
          transformOrigin: 'right center',
        },
        style,
      ]}
    >
      {search && (
        <Leaving gone={searchLeaves}>
          <SearchKey />
        </Leaving>
      )}
      <DiscreetKey />
      {settings && <SettingsKey />}
    </Animated.View>
  )
}

/** The page's tile, which leads back when the page has one above it. */
function Tile({
  fold,
  side,
  back,
  onSide,
  children,
}: {
  fold: SharedValue<number>
  side: number
  back?: HeadBack
  onSide: (width: number) => void
  children: ReactNode
}) {
  const top = useSafeAreaInsets().top
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: (MIDDLE.line - MIDDLE.whole) * fold.value },
      { scale: during(fold.value, [0, 1], [1, SMALL_TILE / side]) },
    ],
  }))
  if (!children) return null
  return (
    <Animated.View
      onLayout={(event) => onSide(event.nativeEvent.layout.width)}
      style={[
        {
          position: 'absolute',
          left: EDGE,
          top: top + MIDDLE.whole - TILE / 2,
          height: TILE,
          justifyContent: 'center',
          transformOrigin: 'left center',
        },
        style,
      ]}
    >
      {back ? <BackTile back={back}>{children}</BackTile> : children}
    </Animated.View>
  )
}

export function BackTile({
  back,
  children,
}: {
  back: HeadBack
  children: ReactNode
}) {
  return (
    <Press
      sink={0.94}
      // Folded, the tile is 35 wide: a finger keeps its 44.
      hitSlop={8}
      accessibilityLabel={`Retour à ${back.label}`}
      onPress={() => {
        haptic.key()
        if (back.go) back.go()
        else router.dismissTo(back.href)
      }}
    >
      {children}
      <BackBadge />
    </Press>
  )
}

/** « ‹ » on the tile's corner. */
function BackBadge() {
  const theme = useTheme()
  const state = useContext(HeadStateContext)
  return (
    <View
      style={{
        position: 'absolute',
        left: -7,
        bottom: -7,
        width: 26,
        height: 26,
        borderRadius: 13,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.card,
        boxShadow: state ? undefined : theme.shadow,
      }}
    >
      {state && <HeadDisc fold={state.fold} />}
      {/* In its own view: a browser paints the disc over a bare icon. */}
      <View>
        <ChevronLeft size={18} color={theme.primary} strokeWidth={2.4} />
      </View>
    </View>
  )
}

/** What the group offers, at the title's end, then beside the eye. */
function End({
  fold,
  kept,
  onWidth,
  children,
}: {
  fold: SharedValue<number>
  /** What the keys take at the end of the line. */
  kept: number
  onWidth: (width: number) => void
  children: ReactNode
}) {
  const top = useSafeAreaInsets().top
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: -(kept + GAP) * fold.value },
      { translateY: (MIDDLE.line - MIDDLE.whole) * fold.value },
      { scale: during(fold.value, [0, 1], [1, SMALL_KEYS]) },
    ],
  }))
  return (
    <Animated.View
      onLayout={(event) => onWidth(event.nativeEvent.layout.width)}
      style={[
        {
          position: 'absolute',
          right: EDGE,
          top: top + MIDDLE.whole - TILE / 2,
          height: TILE,
          justifyContent: 'center',
          transformOrigin: 'right center',
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  )
}

/** The page's field, which slides in the same way as the title leaves. */
function Field({
  fold,
  here,
  from,
  to,
  children,
}: {
  fold: SharedValue<number>
  here: boolean
  /** Its room on the line, from the left and from the right. */
  from: number
  to: number
  children: ReactNode
}) {
  const top = useSafeAreaInsets().top
  const style = useAnimatedStyle(() => ({ opacity: fold.value }))
  if (!children) return null
  return (
    <Animated.View
      {...unread(!here)}
      style={[
        {
          position: 'absolute',
          left: from,
          right: to,
          top: top + MIDDLE.line - KEY / 2,
          height: KEY,
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Sliding here={here}>{children}</Sliding>
    </Animated.View>
  )
}

/** Comes up in its place while it is `here`, goes back down after. */
function Sliding({ here, children }: { here: boolean; children: ReactNode }) {
  const seen = useSharedValue(here ? 1 : 0)
  useEffect(() => {
    seen.value = withTiming(here ? 1 : 0, SLIDE)
  }, [seen, here])
  const style = useAnimatedStyle(() => ({
    opacity: seen.value,
    transform: [{ translateY: (1 - seen.value) * FIGURE.line * 0.7 }],
  }))
  return <Animated.View style={style}>{children}</Animated.View>
}

/** The page's figure, which slides in once the page's own is under it. */
function Figure({
  fold,
  value,
  most,
  kept,
  onWidth,
}: {
  fold: SharedValue<number>
  value: string | null
  most: number
  kept: number
  onWidth: (width: number) => void
}) {
  const top = useSafeAreaInsets().top
  const { width } = useWindowDimensions()
  // The last one stays drawn while it leaves.
  const [last, setLast] = useState(value)
  if (value && value !== last) setLast(value)
  const here = value !== null
  const style = useAnimatedStyle(() => ({ opacity: fold.value }))
  return (
    <View
      {...unread(!here)}
      onLayout={(event) => onWidth(event.nativeEvent.layout.width)}
      style={{
        position: 'absolute',
        right: EDGE + kept + GAP,
        top: top + MIDDLE.line - FIGURE.line / 2,
        height: FIGURE.line,
        maxWidth: most,
        overflow: 'hidden',
      }}
    >
      <Animated.View style={style}>
        <Sliding here={here}>
          <T
            size={width < NARROW ? FIGURE.narrow : FIGURE.size}
            weight="figure"
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1}
            style={{ lineHeight: FIGURE.line, textAlign: 'right' }}
          >
            {last}
          </T>
        </Sliding>
      </Animated.View>
    </View>
  )
}
