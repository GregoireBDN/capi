import { GripVertical } from 'lucide-react-native'
import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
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
  grip?: 'side' | 'corner'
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

  return (
    <View style={{ gap }}>
      {items.map((item, index) => {
        const lifted = drag?.from === index
        return (
          <View
            key={keyOf(item)}
            style={{
              height,
              borderRadius: radius,
              flexDirection: 'row',
              alignItems: 'center',
              zIndex: lifted ? 1 : 0,
              backgroundColor: theme.card,
              boxShadow: lifted ? theme.floating : theme.shadow,
              transform: [{ translateY: shiftOf(index) }],
            }}
          >
            {sortable && (
              <Grip
                label={`Déplacer ${nameOf(item)}`}
                corner={grip === 'corner'}
                index={index}
                last={last}
                step={step}
                lifted={lifted}
                onDrag={follow}
                onDrop={(from, to) => {
                  setDrag(null)
                  onDragging?.(false)
                  if (to !== from) onMove(from, to)
                }}
                onLift={() => {
                  haptic.open()
                  onDragging?.(true)
                }}
              />
            )}
            {children(item)}
          </View>
        )
      })}
    </View>
  )
}

function Grip({
  label,
  corner,
  index,
  last,
  step,
  lifted,
  onLift,
  onDrag,
  onDrop,
}: {
  label: string
  corner: boolean
  index: number
  last: number
  step: number
  lifted: boolean
  onLift: () => void
  onDrag: (drag: Drag) => void
  onDrop: (from: number, to: number) => void
}) {
  const theme = useTheme()
  // The gesture is made once a row; it reads what the last render gave.
  const now = useRef({ index, last, step, onLift, onDrag, onDrop })
  now.current = { index, last, step, onLift, onDrag, onDrop }
  const to = useRef(index)
  const gesture = useMemo(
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
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${index + 1} sur ${last + 1}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const next = index + (nativeEvent.actionName === 'increment' ? 1 : -1)
          if (next < 0 || next > last) return
          haptic.choice()
          onDrop(index, next)
        }}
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
