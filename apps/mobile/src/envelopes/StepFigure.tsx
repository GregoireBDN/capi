import { Minus, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'

/**
 * One value set by − / + keys, as the page's big figure (#1275): a share of
 * the key, what an envelope gives up. A short line under it says what is
 * left.
 */
export function StepFigure({
  value,
  note,
  less,
  more,
  onStep,
}: {
  /** « 25 % », « −40,00 € ». */
  value: string
  note: string
  /** What − and + do, for VoiceOver; `off` greys the key. */
  less: { label: string; off: boolean }
  more: { label: string; off: boolean }
  onStep: (direction: 1 | -1) => void
}) {
  const theme = useTheme()
  const step = (direction: 1 | -1) => {
    haptic.key()
    onStep(direction)
  }
  return (
    <View style={{ gap: 6, paddingTop: 8 }}>
      <View style={{ gap: 8, flexDirection: 'row', alignItems: 'center' }}>
        <RoundKey
          kind="band"
          label={less.label}
          icon={Minus}
          disabled={less.off}
          onPress={() => step(-1)}
        />
        <T
          size={48}
          weight="figure"
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          accessibilityLiveRegion="polite"
          style={{ flex: 1, minWidth: 0, textAlign: 'center' }}
        >
          {value}
        </T>
        <RoundKey
          kind="band"
          label={more.label}
          icon={Plus}
          disabled={more.off}
          onPress={() => step(1)}
        />
      </View>
      <T
        size={16.5}
        color={theme.muted}
        tabular
        accessibilityLiveRegion="polite"
        style={{ textAlign: 'center' }}
      >
        {note}
      </T>
    </View>
  )
}
