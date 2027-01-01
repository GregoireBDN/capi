import { GripVertical } from 'lucide-react-native'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'

/** A finger held this long on a grip takes its row; sooner, the page scrolls. */
const HOLD_MS = 140
const GRIP = 30
/** A grip over a row's corner: 44 points to hold. */
const CORNER = { left: 0, top: 0, width: 44, height: 44 }

/** `list` with the item at `from` put at `to`. */
export function moved<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

interface Drag {
  from: number
  to: number
  dy: number
}

/**
 * Rows of one height put in order by hand: a finger held on a row's grip
 * lifts it, the others make room, letting go drops it. VoiceOver moves a
 * row up or down from its grip (swipe up or down on it).
 *
 * Without a grip (`grip="none"`, the owner, 2027-01-01) the rows are moved
 * only while `arranging`: they tremble as the icons of a phone's home
 * screen, and a finger held anywhere on one takes it. Whoever draws the rows
 * turns `arranging` on (a key by the list's title, a long press on a row).
 *
 * The scroll view around it must stop scrolling while `onDragging` says so.
 */
export function SortList<T>({
  items,
  keyOf,
  nameOf,
  height,
  gap = 8,
  radius = height / 2,
  grip = 'side',
  arranging = false,
  sortable = true,
  onMove,
  onDragging,
  children,
}: {
  items: readonly T[]
  keyOf: (item: T) => string
  /** For VoiceOver: « Déplacer Soldes ». */
  nameOf: (item: T) => string
  /** Of every row. */
  height: number
  gap?: number
  /** Of a row's corners; a pill without it. */
  radius?: number
  /** `corner`: over the row's first corner, which leaves it room, not in a column. */
  grip?: 'side' | 'corner' | 'none'
  /** With `grip="none"`: the rows tremble and are moved whole. */
  arranging?: boolean
  /** Without it, the same rows with no grip. */
  sortable?: boolean
  onMove: (from: number, to: number) => void
  onDragging?: (dragging: boolean) => void
  /** A row's content, after its grip. */
  children: (item: T) => ReactNode
}) {
  const theme = useTheme()
  const [drag, setDrag] = useState<Drag | null>(null)
  const step = height + gap
  const last = items.length - 1

  function shiftOf(index: number): number {
    if (!drag) return 0
    const { from, to, dy } = drag
    if (index === from)
      return Math.min(Math.max(dy, -from * step), (last - from) * step)
    if (from < to && index > from && index <= to) return -step
    if (from > to && index >= to && index < from) return step
    return 0
  }

  const follow = (next: Drag | null) => {
    if (next?.to !== drag?.to && next && drag) haptic.choice()
    setDrag(next)
  }

  const handlers = (index: number) => ({
    index,
    last,
    step,
    onDrag: follow,
    onDrop: (from: number, to: number) => {
      setDrag(null)
      onDragging?.(false)
      if (to !== from) onMove(from, to)
    },
    onLift: () => {
      haptic.open()
      onDragging?.(true)
    },
  })

  return (
    <View style={{ gap }}>
      {items.map((item, index) => {
        const lifted = drag?.from === index
        const row = {
          height,
          borderRadius: radius,
          flexDirection: 'row',
          alignItems: 'center',
          zIndex: lifted ? 1 : 0,
          backgroundColor: theme.card,
          boxShadow: lifted ? theme.floating : theme.shadow,
        } as const
        if (grip === 'none' && sortable && arranging)
          return (
            <View
              key={keyOf(item)}
              style={{
                zIndex: lifted ? 1 : 0,
                transform: [{ translateY: shiftOf(index) }],
              }}
            >
              <Trembling
                label={`Déplacer ${nameOf(item)}`}
                still={lifted}
                odd={index % 2 === 1}
                style={row}
                {...handlers(index)}
              >
                {children(item)}
              </Trembling>
            </View>
          )
        return (
          <View
            key={keyOf(item)}
            style={{ ...row, transform: [{ translateY: shiftOf(index) }] }}
          >
            {sortable && grip !== 'none' && (
              <Grip
                label={`Déplacer ${nameOf(item)}`}
                corner={grip === 'corner'}
                lifted={lifted}
                {...handlers(index)}
              />
            )}
            {children(item)}
          </View>
        )
      })}
    </View>
  )
}

interface Handlers {
  index: number
  last: number
  step: number
  onLift: () => void
  onDrag: (drag: Drag) => void
  onDrop: (from: number, to: number) => void
}

/** A finger held on what it wraps takes the row and follows it. */
function useRowGesture(handlers: Handlers) {
  // The gesture is made once a row; it reads what the last render gave.
  const now = useRef(handlers)
  now.current = handlers
  const to = useRef(handlers.index)
  return useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activateAfterLongPress(HOLD_MS)
        .onStart(() => {
          to.current = now.current.index
          now.current.onLift()
          now.current.onDrag({ from: to.current, to: to.current, dy: 0 })
        })
        .onUpdate(({ translationY }) => {
          const { index: from, last: most, step: by } = now.current
          to.current = Math.min(
            Math.max(from + Math.round(translationY / by), 0),
            most,
          )
          now.current.onDrag({ from, to: to.current, dy: translationY })
        })
        .onFinalize((_event, started) => {
          if (started) now.current.onDrop(now.current.index, to.current)
        }),
    [],
  )
}

/** What VoiceOver needs to move a row: swipe up or down on it. */
function moveActions({ index, last, onDrop }: Handlers, label: string) {
  return {
    accessible: true,
    accessibilityRole: 'adjustable',
    accessibilityLabel: label,
    accessibilityValue: { text: `${index + 1} sur ${last + 1}` },
    accessibilityActions: [{ name: 'increment' }, { name: 'decrement' }],
    onAccessibilityAction: ({
      nativeEvent,
    }: {
      nativeEvent: { actionName: string }
    }) => {
      const next = index + (nativeEvent.actionName === 'increment' ? 1 : -1)
      if (next < 0 || next > last) return
      haptic.choice()
      onDrop(index, next)
    },
  } as const
}

const TILT = 0.7
const TILT_MS = 130

/**
 * A row being arranged: it trembles, a neighbour the other way, still once
 * held, and its content no longer takes a tap.
 */
function Trembling({
  label,
  still,
  odd,
  style,
  children,
  ...handlers
}: Handlers & {
  label: string
  still: boolean
  odd: boolean
  style: object
  children: ReactNode
}) {
  const gesture = useRowGesture(handlers)
  const calm = useReducedMotion()
  const tilt = useSharedValue(0)
  useEffect(() => {
    if (calm || still) {
      cancelAnimation(tilt)
      tilt.value = withTiming(0, { duration: 80 })
      return
    }
    const way = odd ? 1 : -1
    tilt.value = withRepeat(
      withSequence(
        withTiming(way * TILT, { duration: TILT_MS }),
        withTiming(-way * TILT, { duration: TILT_MS }),
      ),
      -1,
      true,
    )
    return () => cancelAnimation(tilt)
  }, [calm, still, odd, tilt])
  const tilted = useAnimatedStyle(() => ({
    transform: [{ rotate: `${tilt.value}deg` }],
  }))
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View {...moveActions(handlers, label)} style={[style, tilted]}>
        <View pointerEvents="none" style={{ flex: 1, alignSelf: 'stretch' }}>
          {children}
        </View>
      </Animated.View>
    </GestureDetector>
  )
}

function Grip({
  label,
  corner,
  lifted,
  ...handlers
}: Handlers & {
  label: string
  corner: boolean
  lifted: boolean
}) {
  const theme = useTheme()
  const gesture = useRowGesture(handlers)
  return (
    <GestureDetector gesture={gesture}>
      <View
        {...moveActions(handlers, label)}
        style={[
          { alignItems: 'center', justifyContent: 'center' },
          corner
            ? { position: 'absolute', zIndex: 1, ...CORNER }
            : { width: GRIP, marginLeft: 6, alignSelf: 'stretch' },
        ]}
      >
        <GripVertical size={21} color={lifted ? theme.primary : theme.muted} />
      </View>
    </GestureDetector>
  )
}
