import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { useWindowDimensions } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useTheme } from '#/lib/theme'
import { LARGEST_TEXT, T, TIGHT_TEXT } from '#/ui/T'
import { InHeader } from '#/ui/TurnLine'
import { EDGE, MIDDLE, SLIDE, TITLE, during, unread } from './head-places'

/**
 * The title from its big place to its small one, with what is under it.
 * Two texts of one shape on the same path, each cut to its own room: the
 * small one takes over half way.
 */
export function Title({
  fold,
  folded,
  from,
  to,
  room,
  endRoom,
  tall,
  two,
  gone,
  title,
  whole,
  line,
}: {
  fold: SharedValue<number>
  folded: boolean
  /** Where it starts from the left, whole then folded. */
  from: number
  to: number
  /** What it has on the folded line. */
  room: number
  /** What the group's own key takes beside the big title. */
  endRoom: number
  /** Something is under it: whole, then folded. */
  tall: boolean
  two: boolean
  /** On the folded line, the page's field has taken its place. */
  gone: boolean
  title: string
  whole: ReactNode
  line: ReactNode
}) {
  const top = useSafeAreaInsets().top
  const { width, fontScale } = useWindowDimensions()
  const big = Math.min(fontScale, LARGEST_TEXT)
  const high = top + MIDDLE.whole - (TITLE.line * big + (tall ? 29 : 0)) / 2
  const both = useSharedValue(two ? 1 : 0)
  useEffect(() => {
    both.value = withTiming(two ? 1 : 0, SLIDE)
  }, [both, two])
  const place = useAnimatedStyle(() => {
    const low =
      top + MIDDLE.line - (TITLE.smallLine + TITLE.words * both.value) / 2
    return {
      transform: [
        { translateX: during(fold.value, [0, 1], [from, to]) },
        { translateY: during(fold.value, [0, 1], [high, low]) },
      ],
    }
  })
  const left = useSharedValue(gone ? 1 : 0)
  useEffect(() => {
    left.value = withTiming(gone ? 1 : 0, SLIDE)
  }, [left, gone])
  const small = TITLE.small / TITLE.size
  const bigText = useAnimatedStyle(() => ({
    opacity: during(fold.value, [0.6, 0.75], [1, 0]),
    transform: [{ scale: during(fold.value, [0, 1], [1, small]) }],
  }))
  const smallText = useAnimatedStyle(() => ({
    opacity: during(fold.value, [0.45, 0.6], [0, 1]) * (1 - left.value),
    transform: [
      { translateY: -10 * left.value },
      { scale: during(fold.value, [0, 1], [1 / small, 1]) },
    ],
  }))
  const above = useAnimatedStyle(() => ({
    opacity: during(fold.value, [0.3, 0.7], [1, 0]),
    transform: [
      { translateY: (TITLE.smallLine - TITLE.line * big - 3) * fold.value },
      { scale: during(fold.value, [0, 1], [1, 0.8]) },
    ],
  }))
  const below = useAnimatedStyle(() => ({
    opacity:
      during(fold.value, [0.6, 1], [0, 1]) * both.value * (1 - left.value),
  }))
  const start = { position: 'absolute', transformOrigin: 'left top' } as const
  return (
    <Animated.View pointerEvents="box-none" style={[start, place]}>
      <Animated.View
        {...unread(folded)}
        style={[start, { width: width - from - EDGE - endRoom }, bigText]}
      >
        <T
          size={TITLE.size}
          weight={600}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={{ lineHeight: TITLE.line }}
        >
          {title}
        </T>
      </Animated.View>
      <Animated.View
        {...unread(!folded)}
        style={[start, { width: room }, smallText]}
      >
        <T
          size={TITLE.small}
          weight={600}
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ lineHeight: TITLE.smallLine, letterSpacing: -0.4 }}
        >
          {title}
        </T>
      </Animated.View>
      <Animated.View
        {...unread(folded)}
        style={[
          start,
          {
            top: TITLE.line * big + 3,
            width: width - from - EDGE - endRoom,
          },
          above,
        ]}
      >
        {whole}
      </Animated.View>
      <Animated.View
        {...unread(!folded)}
        style={[start, { top: TITLE.smallLine, width: room }, below]}
      >
        {line}
      </Animated.View>
    </Animated.View>
  )
}

/** Under the big title: the month's ‹ ›, else a few words. */
export function WholeWords({
  under,
  subtitle,
}: {
  under: ReactNode
  subtitle?: string
}) {
  const theme = useTheme()
  if (under) return <InHeader.Provider value="keys">{under}</InHeader.Provider>
  if (!subtitle) return null
  return (
    <T weight={600} color={theme.primary} numberOfLines={1}>
      {subtitle}
    </T>
  )
}

/** Under the small title: what is said, else the month, still a key. */
export function LineWords({
  said,
  under,
  narrow,
}: {
  said: string | null
  under: ReactNode
  narrow: boolean
}) {
  const theme = useTheme()
  if (said === null)
    return (
      <InHeader.Provider value={narrow ? 'short' : 'name'}>
        {under}
      </InHeader.Provider>
    )
  return (
    <T
      size={13.5}
      weight={600}
      color={theme.primary}
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
      style={{ lineHeight: TITLE.words }}
    >
      {said}
    </T>
  )
}
