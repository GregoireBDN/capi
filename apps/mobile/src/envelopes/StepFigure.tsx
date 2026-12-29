import type { StepKey } from '@capi/shared/step-keys'
import { useWindowDimensions, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { StepDisc, useStepSize } from '#/ui/StepDisc'
import { T } from '#/ui/T'

const FIGURE = 64
/** Its height at that size: the card never moves. */
const ROW = 77
const PADDING = 12
const GAP = 6
/** The panel's margins, both sides. */
const MARGINS = 40
/** A character's width in the narrow face, at most, in em. */
const CHARACTER = 0.425

/** As big as the room between the two keys allows. */
function useFigureSize(value: string): number {
  const { width } = useWindowDimensions()
  const keys = 2 * (useStepSize() + GAP)
  const room = width - MARGINS - 2 * PADDING - keys
  return Math.min(FIGURE, Math.floor(room / (value.length * CHARACTER)))
}

/**
 * One value set by its two keys only, as a white card's big figure (#1275,
 * #1691): a share of the key, a margin, what an envelope gives up. A short
 * line under it says what is left. The web's `StepFigure`.
 */
export function StepFigure({
  value,
  note,
  less,
  more,
  onStep,
}: {
  /** « 25 % », « 40,00 € ». */
  value: string
  note: string
  less: StepKey
  more: StepKey
  onStep: (direction: 1 | -1) => void
}) {
  const theme = useTheme()
  const size = useFigureSize(value)
  return (
    <Card
      style={{ paddingHorizontal: PADDING, paddingTop: 10, paddingBottom: 14 }}
    >
      <View
        style={{
          gap: GAP,
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: ROW,
        }}
      >
        <StepDisc
          text={less.text}
          label={less.label}
          disabled={less.off}
          onPress={() => onStep(-1)}
        />
        <T
          size={size}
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
        <StepDisc
          text={more.text}
          label={more.label}
          disabled={more.off}
          onPress={() => onStep(1)}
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
    </Card>
  )
}
