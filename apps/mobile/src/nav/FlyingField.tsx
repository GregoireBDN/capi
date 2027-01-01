import { Search } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { ASK_CAPI } from '@capi/shared/ask-capi'
import { fieldFlight } from '@capi/shared/field-flight'
import { useTheme } from '#/lib/theme'
import { PILL } from '#/ui/FieldPill'
import { T } from '#/ui/T'
import {
  EDGE,
  FADE,
  HEAD,
  KEY,
  MIDDLE,
  SMALL_KEYS,
  unread,
} from './head-places'

const ON_PAGE = { at: 0, narrows: 0 }

/** Where the page's own field starts, under the status bar. */
const PLACE = HEAD.whole + FADE
/** How far the page moves before it touches the folded line, then once its
 *  middle is on the line's. */
const TOUCHES = PLACE - HEAD.line
const WAY = PILL.height / 2 + HEAD.line - MIDDLE.line
/** The page moved by that much, the field is the magnifier. */
export const LANDS = TOUCHES + WAY

/** The page's own field, on its way to the header's magnifier. */
export interface Flight {
  /** From 0 on the page to 1 the magnifier, and how narrow it is there. */
  way: SharedValue<{ at: number; narrows: number }>
  moved: SharedValue<number>
  /** It is the magnifier: a finger can touch it there. */
  landed: boolean
}

function flown(moved: number, farthest: number) {
  'worklet'
  return fieldFlight({
    under: moved - TOUCHES,
    way: WAY,
    left: farthest - moved,
  })
}

/**
 * The home's « Demander à Capi » turns into the magnifier as its page moves
 * under the folded header, with the finger (the owner, 2026-12-31, #1869,
 * then 2027-01-01; the way is `@capi/shared/field-flight`). `on`: the page
 * has such a field.
 */
export function useFieldFlight(
  on: boolean,
  moved: SharedValue<number>,
  farthest: SharedValue<number>,
): Flight | null {
  const still = useReducedMotion()
  const way = useDerivedValue(() => {
    const now = on ? flown(moved.value, farthest.value) : ON_PAGE
    // Without motion, the one then the other.
    return still && now.at < 1 ? ON_PAGE : now
  })
  // A page drawn anew at its place finds the field where it was.
  const [there] = useState(
    () => on && flown(moved.value, farthest.value).at === 1,
  )
  const [landed, setLanded] = useState(there)
  useAnimatedReaction(
    () => way.value.at === 1,
    (now, before) => {
      if (now !== (before ?? there)) scheduleOnRN(setLanded, now)
    },
  )
  return on ? { way, moved, landed } : null
}

/** The field at its place on the page, unseen once it has left. */
export function FieldPlace({
  flight,
  children,
}: {
  flight: Flight
  children: ReactNode
}) {
  const { way } = flight
  const style = useAnimatedStyle(() => ({ opacity: way.value.at > 0 ? 0 : 1 }))
  return (
    <Animated.View {...unread(flight.landed)} style={style}>
      {children}
    </Animated.View>
  )
}

/** The magnifier at its place in the header, seen once it is there. */
export function Landing({
  flight,
  children,
}: {
  flight: Flight
  children: ReactNode
}) {
  const { way } = flight
  const style = useAnimatedStyle(() => ({ opacity: way.value.at < 1 ? 0 : 1 }))
  return (
    <Animated.View {...unread(!flight.landed)} style={style}>
      {children}
    </Animated.View>
  )
}

const DISC = KEY * SMALL_KEYS
const ICON = 22 * SMALL_KEYS

/**
 * Between the two, the field itself, as high as it would be on its page: it
 * narrows into the disc, its words and its colour go. `end`: what is after the
 * magnifier on the line.
 */
export function FlyingField({ flight, end }: { flight: Flight; end: number }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const top = useSafeAreaInsets().top
  const { way, moved } = flight
  const pill = useAnimatedStyle(() => {
    const { at, narrows } = way.value
    const page = 1 - narrows
    const height = PILL.height * page + DISC * narrows
    const middle = Math.max(LANDS - moved.value, 0) + MIDDLE.line
    return {
      opacity: at > 0 && at < 1 ? 1 : 0,
      top: top + middle - height / 2,
      right: EDGE * page + end * narrows,
      width: (width - 2 * EDGE) * page + DISC * narrows,
      height,
      paddingLeft: PILL.inset * page + ((DISC - ICON) / 2) * narrows,
    }
  })
  const seen = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - way.value.narrows * 1.7),
  }))
  const onPage = useAnimatedStyle(() => ({
    opacity: 1 - way.value.narrows,
  }))
  const onHead = useAnimatedStyle(() => ({
    opacity: way.value.narrows,
  }))
  const disc = [StyleSheet.absoluteFill, { borderRadius: PILL.height / 2 }]
  return (
    <Animated.View
      {...unread(true)}
      style={[
        { position: 'absolute', flexDirection: 'row', alignItems: 'center' },
        pill,
      ]}
    >
      {/* Under both, so that the page is never seen through them. */}
      <View style={[disc, { backgroundColor: theme.card }]} />
      <Animated.View
        style={[
          disc,
          { backgroundColor: theme.card, boxShadow: theme.shadow },
          onPage,
        ]}
      />
      <Animated.View
        style={[
          disc,
          { backgroundColor: theme.headKey, boxShadow: theme.keyShadow },
          onHead,
        ]}
      />
      <View>
        <Search size={ICON} color={theme.foreground} />
        <Animated.View style={[StyleSheet.absoluteFill, onPage]}>
          <Search size={ICON} color={theme.primary} />
        </Animated.View>
      </View>
      <Animated.View
        style={[{ flex: 1, overflow: 'hidden', marginLeft: PILL.gap }, seen]}
      >
        <T size={PILL.words} color={theme.muted} numberOfLines={1}>
          {ASK_CAPI}
        </T>
      </Animated.View>
    </Animated.View>
  )
}
