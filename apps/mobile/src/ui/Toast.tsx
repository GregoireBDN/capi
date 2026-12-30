import { toastLines, toastTextScale } from '@capi/shared/toast-lines'
import { Check } from 'lucide-react-native'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform, useWindowDimensions, View } from 'react-native'
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { FullWindowOverlay } from 'react-native-screens'
import { EXAMPLE_ONLY, lookingAtExample } from '#/lib/example'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { LARGEST_TEXT, T } from './T'

export interface Message {
  /**
   * A few words, without a full stop. Too long for the screen, they are cut
   * in two lines at their « · », « : » or comma (`toastLines`).
   */
  text: string
  /** Always under them: which one, or a list, a line each. */
  detail?: string
  /** What was asked is done, unless said otherwise. */
  tone?: 'done' | 'failed' | 'info'
  action?: { label: string; run: () => void }
}

let shown: Message | null = null
const listeners = new Set<() => void>()

/** Says it at the top of the screen; the newest takes the last one's place. */
export function toast(message: Message | null) {
  shown = message
  listeners.forEach((listener) => listener())
}

/** What could not be done, in the words of the failure. */
export const toastFailed = (text: string) =>
  // « Voir un exemple » (#1538): nothing is saved there, said once.
  toast(
    lookingAtExample()
      ? { text: EXAMPLE_ONLY, tone: 'info' }
      : { text, tone: 'failed' },
  )

const SHOWN_MS = 4_000
/** Time to read, then to reach « Annuler » at the top of the screen. */
const SHOWN_WITH_ACTION_MS = 6_000
const HEIGHT = 50
/** Out of sight above the screen's edge. */
const AWAY = -(HEIGHT + 30)
const LEAVES_IN_MS = 180
const SPRING = { mass: 0.6, stiffness: 240, damping: 20 }
/** A flick up as short as this sends it away. */
const FLICK = -12

/**
 * What was just done, or could not be, with its undo: a white bubble as wide
 * as its words at the top of the screen, as on the web (`sonner.tsx`, the
 * owner's « Bulle en haut », #1628), so it never covers the tab bar, a
 * panel's keys or the keyboard. On an iPhone a half panel lies over the app's
 * own views: the bubble has a window above them all.
 */
export function Toaster({ top }: { top: number }) {
  const message = useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => shown,
  )
  // Kept while it leaves: the overlay goes with its last bubble.
  const [drawn, setDrawn] = useState<Message | null>(null)
  if (message && message !== drawn) setDrawn(message)
  useEffect(() => {
    if (message) {
      const stays = message.action ? SHOWN_WITH_ACTION_MS : SHOWN_MS
      const timer = setTimeout(() => toast(null), stays)
      return () => clearTimeout(timer)
    }
    const gone = setTimeout(() => setDrawn(null), LEAVES_IN_MS)
    return () => clearTimeout(gone)
  }, [message])
  if (!drawn) return null
  const bubble = (
    <Bubble
      key={drawn.text}
      message={drawn}
      leaving={message === null}
      top={top}
    />
  )
  if (Platform.OS !== 'ios') return bubble
  return (
    <FullWindowOverlay>
      <GestureHandlerRootView style={{ flex: 1 }} pointerEvents="box-none">
        {bubble}
      </GestureHandlerRootView>
    </FullWindowOverlay>
  )
}

function Bubble({
  message,
  leaving,
  top,
}: {
  message: Message
  leaving: boolean
  top: number
}) {
  const y = useSharedValue(AWAY)
  useEffect(() => {
    y.value = leaving
      ? withTiming(AWAY, { duration: LEAVES_IN_MS })
      : withSpring(0, SPRING)
  }, [leaving, y])
  const placed = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }))
  // Follows a finger up, resists it down.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .onUpdate(({ translationY }) => {
      y.value = translationY < 0 ? translationY : translationY / 6
    })
    .onEnd(({ translationY }) => {
      if (translationY < FLICK) toast(null)
      else y.value = withSpring(0, SPRING)
    })
  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        top: top + 8,
        left: 12,
        right: 12,
        alignItems: 'center',
      }}
    >
      <GestureDetector gesture={swipe}>
        <Animated.View accessibilityLiveRegion="polite" style={placed}>
          <ToastBubble message={message} />
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

/** The message in its one or two lines, for this screen and text size. */
function useLines({ text, detail, action }: Message) {
  const { width, fontScale } = useWindowDimensions()
  const lines = detail
    ? { title: text, detail }
    : toastLines(text, {
        screen: width,
        action: action?.label,
        textScale: Math.min(fontScale, LARGEST_TEXT),
      })
  return { ...lines, scale: toastTextScale(width) }
}

/** The bubble itself, without its motion (the gallery draws it still). */
export function ToastBubble({ message }: { message: Message }) {
  const theme = useTheme()
  const { tone = 'done', action } = message
  const { title, detail, scale } = useLines(message)
  return (
    <View
      style={{
        maxWidth: '100%',
        minHeight: HEIGHT,
        paddingLeft: 11,
        paddingRight: action ? 8 : 20,
        borderRadius: HEIGHT / 2,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
        backgroundColor: theme.card,
        boxShadow: theme.floating,
      }}
    >
      <ToneDisc tone={tone} />
      <View style={{ flexShrink: 1, paddingVertical: 8 }}>
        <T size={16 * scale} weight={600} numberOfLines={1}>
          {title}
        </T>
        {detail?.split('\n').map((line, index) => (
          <T
            key={index}
            size={15 * scale}
            color={theme.muted}
            numberOfLines={1}
          >
            {line}
          </T>
        ))}
      </View>
      {action && (
        <Press
          onPress={() => {
            action.run()
            toast(null)
          }}
          style={{
            height: 44,
            paddingLeft: 6,
            paddingRight: 12,
            justifyContent: 'center',
          }}
        >
          <T size={16 * scale} weight={600} color={theme.primary}>
            {action.label}
          </T>
        </Press>
      )}
    </View>
  )
}

const DISC = 28

/** ✓ done, « ! » failed, « i » to know: a shape, not a colour alone. */
function ToneDisc({ tone }: { tone: NonNullable<Message['tone']> }) {
  const theme = useTheme()
  const [back, ink] = {
    done: [theme.done, theme.onDone],
    failed: [theme.destructive, theme.onDestructive],
    info: [theme.primary, theme.onPrimary],
  }[tone]
  return (
    <View
      style={{
        width: DISC,
        height: DISC,
        borderRadius: DISC / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: back,
      }}
    >
      {tone === 'done' ? (
        <Check size={16} color={ink} strokeWidth={3} />
      ) : (
        <Mark color={ink} turned={tone === 'info'} />
      )}
    </View>
  )
}

/** « ! », or « i » once turned over. */
function Mark({ color, turned }: { color: string; turned: boolean }) {
  const part = (height: number) => (
    <View
      style={{ width: 3, height, borderRadius: 1.5, backgroundColor: color }}
    />
  )
  return (
    <View
      style={{ gap: 2.5, transform: [{ rotate: turned ? '180deg' : '0deg' }] }}
    >
      {part(8)}
      {part(3)}
    </View>
  )
}
