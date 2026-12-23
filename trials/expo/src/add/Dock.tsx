import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Euro,
  LayoutGrid,
  SlidersHorizontal,
} from 'lucide-react-native'
import { useEffect } from 'react'
import { ActivityIndicator, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import type { SharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { mix, pale, useTheme } from '../lib/theme'
import { Press } from '../ui/Press'
import { T } from '../ui/T'

const STEPS = [
  { label: 'Montant', icon: Euro },
  { label: 'Jour et compte', icon: CalendarDays },
  { label: 'Réglages', icon: SlidersHorizontal },
]
export const LAST_STEP = STEPS.length - 1
const THUMB = 40

/** The keys at the thumb, riding on the keyboard: ‹, the steps, › then ✓. */
export function Dock({
  step,
  ready,
  busy,
  lift,
  showAll,
  onToggleAll,
  onStep,
  onNext,
}: {
  step: number
  /** The amount and the category are there. */
  ready: boolean
  busy: boolean
  lift: SharedValue<number>
  showAll: boolean
  onToggleAll: () => void
  onStep: (step: number) => void
  onNext: () => void
}) {
  const theme = useTheme()
  const { bottom } = useSafeAreaInsets()
  const rest = Math.max(bottom, 14)
  const ride = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(lift.value + 8 - rest, 0) }],
  }))
  const at = useSharedValue(step)
  const track = useSharedValue(0)
  useEffect(() => {
    at.value = withSpring(step, { mass: 0.5, stiffness: 320, damping: 26 })
  }, [step, at])
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: (at.value * (track.value - THUMB)) / LAST_STEP }],
  }))
  const last = step === LAST_STEP
  const Next = last ? Check : ChevronRight
  const tint = pale(theme.primary, theme.panelCard, theme)
  return (
    <Animated.View
      style={[
        { position: 'absolute', left: 18, right: 18, bottom: rest, gap: 8 },
        ride,
      ]}
    >
      {step === 0 && (
        <Press
          sink={0.98}
          onPress={onToggleAll}
          style={{
            height: 50,
            borderRadius: 25,
            flexDirection: 'row',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.panelCard,
            boxShadow: theme.floating,
          }}
        >
          <LayoutGrid size={19} color={theme.primary} />
          <T size={17} weight={600} color={theme.primary}>
            {showAll ? 'Mes raccourcis' : 'Toutes les catégories'}
          </T>
        </Press>
      )}
      <View
        style={{
          height: 60,
          borderRadius: 30,
          paddingHorizontal: 9,
          gap: 14,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.panelCard,
          boxShadow: theme.floating,
        }}
      >
        <Press
          accessibilityLabel="Étape précédente"
          disabled={step === 0}
          onPress={() => onStep(step - 1)}
          style={{
            width: 44,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: step === 0 ? 0.3 : 1,
          }}
        >
          <ChevronLeft size={24} color={theme.foreground} />
        </Press>
        <View
          onLayout={(event) => {
            track.value = event.nativeEvent.layout.width
          }}
          style={{
            flex: 1,
            height: THUMB,
            borderRadius: THUMB / 2,
            flexDirection: 'row',
            justifyContent: 'space-between',
            backgroundColor: mix(theme.primary, theme.panelCard, 0.12),
          }}
        >
          <Animated.View
            style={[
              {
                position: 'absolute',
                width: THUMB,
                height: THUMB,
                borderRadius: THUMB / 2,
                backgroundColor: theme.primary,
              },
              thumb,
            ]}
          />
          {STEPS.map(({ label, icon: Icon }, index) => (
            <Press
              key={label}
              hitSlop={8}
              accessibilityLabel={label}
              accessibilityState={{ selected: index === step }}
              onPress={() => (index > step ? onNext() : onStep(index))}
              style={{
                width: THUMB,
                height: THUMB,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon
                size={19}
                color={index === step ? theme.onPrimary : theme.primary}
              />
            </Press>
          ))}
        </View>
        <Press
          sink={0.9}
          accessibilityLabel={last ? 'Ajouter' : 'Suivant'}
          disabled={busy}
          onPress={onNext}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: ready ? theme.primary : tint,
          }}
        >
          {busy ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Next
              size={24}
              strokeWidth={2.6}
              color={ready ? theme.onPrimary : theme.primary}
            />
          )}
        </Press>
      </View>
    </Animated.View>
  )
}
