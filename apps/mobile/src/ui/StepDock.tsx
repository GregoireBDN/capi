import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { mix, pale, useTheme } from '#/lib/theme'
import { KeyboardDock } from './KeyboardDock'
import { Press } from './Press'

export interface DockStep {
  label: string
  icon: LucideIcon
}

const THUMB = 40

/** The steps at the thumb, riding on the keyboard: ‹, each step, › then ✓. */
export function StepDock({
  steps,
  step,
  ready,
  busy,
  doneLabel,
  above,
  onStep,
  onNext,
}: {
  steps: readonly DockStep[]
  step: number
  /** This step has what it needs. */
  ready: boolean
  busy: boolean
  /** What ✓ does, for VoiceOver: « Ajouter ». */
  doneLabel: string
  /** A key over the bar. */
  above?: ReactNode
  onStep: (step: number) => void
  onNext: () => void
}) {
  const theme = useTheme()
  const last = step === steps.length - 1
  const turns = Math.max(steps.length - 1, 1)
  const at = useSharedValue(step)
  const track = useSharedValue(0)
  // Six steps on a narrow phone: each takes its share, never more than the thumb.
  const [room, setRoom] = useState(0)
  const size = room > 0 ? Math.min(THUMB, room / steps.length) : THUMB
  useEffect(() => {
    at.value = withSpring(step, { mass: 0.5, stiffness: 320, damping: 26 })
  }, [step, at])
  const thumb = useAnimatedStyle(() => ({
    transform: [{ translateX: (at.value * (track.value - size)) / turns }],
  }))
  const Next = last ? Check : ChevronRight
  const tint = pale(theme.primary, theme.panelCard, theme)
  return (
    <KeyboardDock>
      {above}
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
            setRoom(event.nativeEvent.layout.width)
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
                width: size,
                height: THUMB,
                borderRadius: THUMB / 2,
                backgroundColor: theme.primary,
              },
              thumb,
            ]}
          />
          {steps.map(({ label, icon: Icon }, index) => (
            <Press
              key={label}
              hitSlop={8}
              accessibilityLabel={label}
              accessibilityState={{ selected: index === step }}
              onPress={() => (index > step ? onNext() : onStep(index))}
              style={{
                width: size,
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
          accessibilityLabel={last ? doneLabel : 'Suivant'}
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
    </KeyboardDock>
  )
}
