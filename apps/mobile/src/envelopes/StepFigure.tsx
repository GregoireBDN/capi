import type { StepKeys } from '@capi/shared/step-keys'
import { useWindowDimensions, View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { StepDisc, useStepRoom } from '#/ui/StepDisc'
import { T } from '#/ui/T'

const FIGURE = 64
/** Its height at that size: the card never moves. */
const ROW = 77
const PADDING = 12
/** The panel's margins, both sides. */
const MARGINS = 40
/** A character's width in the narrow face, at most, in em. */
const CHARACTER = 0.425

/**
 * One value set by its two keys only, as a white card's big figure (#1275,
 * #1691): a share of the key, a margin, what an envelope gives up. A short
 * line under it says what is left. The web's `StepFigure`.
 */
export function StepFigure({
  value,
  note,
  ...keys
}: StepKeys & {
  /** « 25 % », « 40,00 € ». */
  value: string
  note: string
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const { gap, room } = useStepRoom()
  // As big as the room between the two keys allows.
  const place = width - MARGINS - 2 * PADDING - room
  const size = Math.floor(place / (value.length * CHARACTER))
  return (
    <Card
      style={{ paddingHorizontal: PADDING, paddingTop: 10, paddingBottom: 14 }}
    >
      <View
        style={{
          gap,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: ROW,
        }}
      >
        <StepDisc by={-1} {...keys} />
        <T
          size={Math.min(FIGURE, size)}
          weight="figure"
          tabular
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1}
          accessibilityLiveRegion="polite"
          style={{ flexShrink: 1 }}
        >
          {value}
        </T>
        <StepDisc by={1} {...keys} />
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
