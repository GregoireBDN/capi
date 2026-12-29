import { useWindowDimensions } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from './Press'
import { T } from './T'

const SIZE = 62
/** On a phone 320 points wide. */
const NARROW_SIZE = 54
const NARROW = 350

/** The keys' size, for what sits between them. */
export function useStepSize() {
  return useWindowDimensions().width < NARROW ? NARROW_SIZE : SIZE
}

/**
 * A big round key on each side of a figure (#1691, the owner's « De chaque
 * côté »): it says what it does, « −10 € », « +5 % ». Pale blue on a white
 * card, white on the page. The web's `StepDisc`.
 */
export function StepDisc({
  text,
  label,
  disabled = false,
  onPage = false,
  onPress,
}: {
  /** What a tap does, on the key: « −10 € ». */
  text: string
  /** The same for VoiceOver: « Moins 10 € ». */
  label: string
  disabled?: boolean
  onPage?: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const size = useStepSize()
  return (
    <Press
      sink={0.92}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.key()
        onPress()
      }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
        backgroundColor: onPage ? theme.card : theme.band,
        boxShadow: onPage ? theme.shadow : undefined,
      }}
    >
      <T
        // « +7,35 € », the last step of what is left.
        size={(text.length > 6 ? 14 : 17) * (size / SIZE)}
        weight={600}
        tabular
        color={theme.primary}
        numberOfLines={1}
        maxFontSizeMultiplier={1}
        style={{ letterSpacing: -0.3 }}
      >
        {text}
      </T>
    </Press>
  )
}
