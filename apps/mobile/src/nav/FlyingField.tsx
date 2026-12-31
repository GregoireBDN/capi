import { Search } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { ASK_CAPI } from '@capi/shared/ask-capi'
import { FIELD_FLIGHT, fieldFlight } from '@capi/shared/field-flight'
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

/** Where the page's own field starts, under the status bar. */
const PLACE = HEAD.whole + FADE
/** How far the page moves before it touches the folded line. */
const TOUCHES = PLACE - HEAD.line

/** The page's own field, on its way to the header's magnifier. */
export interface Flight {
  /** 0 on the page, 1 the magnifier. */
  at: SharedValue<number>
  moved: SharedValue<number>
  /** It is the magnifier: a finger can touch it there. */
  landed: boolean
}

/**
 * The home's « Demander à Capi » flies to the magnifier's place once it
 * touches the folded header, and back when it is in sight again (the owner,
 * 2026-12-31, #1869; the way is `@capi/shared/field-flight`). `on`: the page
 * has such a field.
 */
export function useFieldFlight(
  on: boolean,
  moved: SharedValue<number>,
): Flight | null {
  // A page drawn anew at its place finds the field where it was.
  const [there] = useState(() => on && moved.value >= TOUCHES)
  const at = useSharedValue(there ? 1 : 0)
  const [landed, setLanded] = useState(there)
  useAnimatedReaction(
    () => on && moved.value >= TOUCHES,
    (goes, went) => {
      if (goes === (went ?? there)) return
      at.value = withTiming(goes ? 1 : 0, {
        duration: goes
          ? FIELD_FLIGHT.up * (1 - at.value)
          : FIELD_FLIGHT.back * at.value,
        easing: Easing.linear,
      })
    },
  )
  useAnimatedReaction(
    () => at.value === 1,
    (now, before) => {
      if (now !== (before ?? there)) scheduleOnRN(setLanded, now)
    },
  )
  return on ? { at, moved, landed } : null
}

/** The field at its place on the page, unseen once it has left. */
export function FieldPlace({
  flight,
  children,
}: {
  flight: Flight
  children: ReactNode
}) {
  const { at } = flight
  const style = useAnimatedStyle(() => ({ opacity: at.value > 0 ? 0 : 1 }))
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
  const { at } = flight
  const style = useAnimatedStyle(() => ({ opacity: at.value < 1 ? 0 : 1 }))
  return (
    <Animated.View {...unread(!flight.landed)} style={style}>
      {children}
    </Animated.View>
  )
}

const DISC = KEY * SMALL_KEYS
const ICON = 22 * SMALL_KEYS

/**
 * Between the two, the field itself: it narrows into the disc, its words
 * and its colour go, and it climbs into the line. `end`: what is after the
 * magnifier on the line.
 */
export function FlyingField({ flight, end }: { flight: Flight; end: number }) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const top = useSafeAreaInsets().top
  const { at, moved } = flight
  const pill = useAnimatedStyle(() => {
    const { narrows, climbs } = fieldFlight(at.value)
    const page = 1 - narrows
    // Its place on the page, which moves under it, never under the line.
    const from = Math.max(PLACE - moved.value, HEAD.line)
    return {
      opacity: at.value > 0 && at.value < 1 ? 1 : 0,
      top: top + from * (1 - climbs) + (MIDDLE.line - DISC / 2) * climbs,
      right: EDGE * page + end * narrows,
      width: (width - 2 * EDGE) * page + DISC * narrows,
      height: PILL.height * page + DISC * narrows,
      paddingLeft: PILL.inset * page + ((DISC - ICON) / 2) * narrows,
    }
  })
  const seen = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - fieldFlight(at.value).narrows * 1.7),
  }))
  const onPage = useAnimatedStyle(() => ({
    opacity: 1 - fieldFlight(at.value).narrows,
  }))
  const onHead = useAnimatedStyle(() => ({
    opacity: fieldFlight(at.value).narrows,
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
