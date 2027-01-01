import { DECK_SWIPE } from '@capi/shared/welcome-deck'
import type { DeckAnswers, DeckCard } from '@capi/shared/welcome-deck'
import { Check } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { View, useWindowDimensions } from 'react-native'
import type { ViewStyle } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'
import { useInk } from './ink'
import { NeedPicture } from './NeedPicture'
import { Key, Title } from './parts'
import { Foot } from './Stage'

/** How long a card takes to leave, or to come back. */
const MOVE = 320
const EASE_OUT = Easing.bezier(0.2, 0.8, 0.2, 1)

/** A card just answered, on its way out from where the finger left it. */
interface Leaving {
  card: DeckCard
  yes: boolean
  from: number
}

/** « Oui » or « Non » on the card, clearer as it is pulled. */
function Stamp({ yes, x }: { yes: boolean; x: SharedValue<number> }) {
  const theme = useTheme()
  const shown = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max((x.value / DECK_SWIPE) * (yes ? 1 : -1), 0), 1),
  }))
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          top: 30,
          [yes ? 'left' : 'right']: 28,
          paddingHorizontal: 18,
          paddingVertical: 6,
          borderRadius: 24,
          backgroundColor: yes ? theme.primary : theme.foreground,
          transform: [{ rotate: yes ? '-10deg' : '10deg' }],
        },
        shown,
      ]}
    >
      <T
        size={24}
        weight={700}
        color={yes ? theme.onPrimary : theme.background}
      >
        {yes ? 'Oui' : 'Non'}
      </T>
    </Animated.View>
  )
}

/** A card's white surface, filling the deck. */
function useSurface(): ViewStyle {
  const theme = useTheme()
  return {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    padding: 16,
    borderRadius: 30,
    backgroundColor: theme.card,
    boxShadow: theme.shadow,
  }
}

/** A card moved by `x`, leaning with it. */
function Moved({
  card,
  x,
  children,
}: {
  card: DeckCard
  x: SharedValue<number>
  children?: ReactNode
}) {
  const theme = useTheme()
  const surface = useSurface()
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { rotate: `${x.value / 20}deg` }],
  }))
  return (
    <Animated.View collapsable={false} style={[surface, moved]}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          flex: 1,
          gap: 8,
          padding: 16,
          borderRadius: 20,
          overflow: 'hidden',
          justifyContent: 'center',
          backgroundColor: theme.background,
        }}
      >
        <NeedPicture parts={card.picture} />
      </View>
      <View accessible style={{ gap: 4, paddingHorizontal: 4, paddingTop: 14 }}>
        <T
          size={25}
          weight={600}
          maxFontSizeMultiplier={1.1}
          style={{ lineHeight: 28, letterSpacing: -0.5 }}
        >
          {card.question}
        </T>
        <T
          size={17}
          color={theme.muted}
          maxFontSizeMultiplier={1.1}
          style={{ minHeight: 46, lineHeight: 23 }}
        >
          {card.say}
        </T>
      </View>
      {children}
    </Animated.View>
  )
}

/** The card asked, which the finger pulls; `from`: it comes back from there. */
function Asked({
  card,
  from,
  onAnswer,
}: {
  card: DeckCard
  from: number
  onAnswer: (yes: boolean, at: number) => void
}) {
  const x = useSharedValue(from)
  useEffect(() => {
    if (from !== 0)
      x.value = withTiming(0, { duration: MOVE, easing: EASE_OUT })
  }, [from, x])
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-10, 10])
    .failOffsetY([-16, 16])
    .onUpdate(({ translationX }) => {
      x.value = translationX
    })
    .onEnd(({ translationX }) => {
      if (Math.abs(translationX) > DECK_SWIPE) {
        onAnswer(translationX > 0, translationX)
      } else x.value = withTiming(0, { duration: 250, easing: EASE_OUT })
    })
  return (
    <GestureDetector gesture={swipe}>
      <Moved card={card} x={x}>
        <Stamp yes x={x} />
        <Stamp yes={false} x={x} />
      </Moved>
    </GestureDetector>
  )
}

/** The card answered, leaving over the next one. */
function Gone({
  leaving: { card, yes, from },
  far,
}: {
  leaving: Leaving
  far: number
}) {
  const x = useSharedValue(from)
  useEffect(() => {
    x.value = withTiming(yes ? far : -far, {
      duration: MOVE,
      easing: Easing.in(Easing.ease),
    })
  }, [far, x, yes])
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}
    >
      <Moved card={card} x={x} />
    </View>
  )
}

/** How far one is: a dash a card. */
function Dashes({ at, count }: { at: number; count: number }) {
  const ink = useInk()
  return (
    <View
      accessible
      accessibilityLabel={`${at + 1} sur ${count}`}
      style={{ flexDirection: 'row', gap: 6 }}
    >
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={{
            flex: 1,
            height: 6,
            borderRadius: 3,
            backgroundColor: index <= at ? ink.text : ink.track,
          }}
        />
      ))}
    </View>
  )
}

/** The cards waiting under the one asked. */
function Waiting({ count }: { count: number }) {
  const surface = useSurface()
  return [
    { down: 38, scale: 0.9, opacity: 0.3 },
    { down: 20, scale: 0.95, opacity: 0.55 },
  ]
    .slice(2 - Math.min(count, 2))
    .map(({ down, scale, opacity }) => (
      <View
        key={down}
        style={[
          surface,
          { opacity, transform: [{ translateY: down }, { scale }] },
        ]}
      />
    ))
}

/**
 * The cards of « On garde quoi ? », one at a time: pulled to the right it
 * is « Oui », to the left « Non » (the owner, 2027-01-01, « un peu comme
 * sur Tinder »), as the two keys say. The next card answers at once, while
 * the last one leaves; « Retour » brings it back with its answer.
 */
export function NeedCards({
  cards,
  at,
  answers,
  onAnswer,
  onBack,
}: {
  cards: readonly DeckCard[]
  /** The card asked. */
  at: number
  /** What was answered: a card taken back says its own. */
  answers: DeckAnswers
  onAnswer: (yes: boolean) => void
  /** The card before, or the screen before the first one. */
  onBack: () => void
}) {
  const still = useReducedMotion()
  const window = useWindowDimensions()
  const far = window.width * 1.2
  const [leaving, setLeaving] = useState<Leaving | null>(null)
  /** The card comes back from the side it left by. */
  const [back, setBack] = useState(false)
  const card = cards[at]
  const given = answers[card.id]

  useEffect(() => {
    if (!leaving) return
    const done = setTimeout(() => setLeaving(null), MOVE)
    return () => clearTimeout(done)
  }, [leaving])

  const answer = (yes: boolean, from = 0) => {
    haptic.choice()
    setLeaving(still ? null : { card, yes, from })
    setBack(false)
    onAnswer(yes)
  }
  const from = back && !still && given !== undefined ? (given ? far : -far) : 0
  return (
    <>
      <View style={{ gap: 12 }}>
        <Dashes at={at} count={cards.length} />
        <Title small title="On garde quoi ?" />
      </View>
      <View
        style={{
          height: Math.min(Math.max(window.height - 300, 300), 430),
          marginBottom: 18,
        }}
      >
        <Waiting count={cards.length - at - 1} />
        <Asked key={card.id} card={card} from={from} onAnswer={answer} />
        {leaving && <Gone key={leaving.card.id} leaving={leaving} far={far} />}
      </View>
      <Foot>
        {/* The way back on the left; an answer given before keeps its tick. */}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Key
              quiet
              label="Retour"
              onPress={() => {
                setLeaving(null)
                setBack(true)
                onBack()
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Key
              second
              label="Non"
              icon={given === false ? Check : undefined}
              onPress={() => answer(false)}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Key
              label="Oui"
              icon={given === true ? Check : undefined}
              onPress={() => answer(true)}
            />
          </View>
        </View>
      </Foot>
    </>
  )
}
