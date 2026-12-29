import type { StepKeys } from '@capi/shared/step-keys'
import { Minus, Plus } from 'lucide-react-native'
import { useWindowDimensions } from 'react-native'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import { Press } from './Press'

const SIZE = 46
const GAP = 14
/** On a phone 320 points wide. */
const NARROW = 350
const NARROW_GAP = 8

/** What parts the keys from the figure, and the room the two take. */
export function useStepRoom() {
  const gap = useWindowDimensions().width < NARROW ? NARROW_GAP : GAP
  return { gap, room: 2 * (SIZE + gap) }
}

/**
 * « − » or « + » against a big figure (#1691): a solid blue disc, like the
 * sign of a balance (`SignSwitch`), grey when it can go no further. The web's
 * `StepDisc`.
 */
export function StepDisc({
  by,
  less,
  more,
  onStep,
}: StepKeys & {
  /** Which of the two it is. */
  by: 1 | -1
}) {
  const theme = useTheme()
  const { label, off } = by === 1 ? more : less
  const Icon = by === 1 ? Plus : Minus
  return (
    <Press
      sink={0.9}
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={() => {
        haptic.key()
        onStep(by)
      }}
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: SIZE / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: off
          ? mix(theme.foreground, theme.card, 0.08)
          : theme.primary,
        boxShadow: off ? undefined : `0px 6px 12px -5px ${theme.primary}99`,
      }}
    >
      <Icon
        size={24}
        strokeWidth={2.8}
        color={off ? theme.muted : theme.onPrimary}
      />
    </Press>
  )
}
