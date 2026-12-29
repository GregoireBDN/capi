import type { StepKeys } from '@capi/shared/step-keys'
import { useWindowDimensions, View } from 'react-native'
import { Beside, UNIT_SIZE } from '#/amount/MoneyFigure'
import { useTheme } from '#/lib/theme'
import { StepDisc, useStepRoom } from '#/ui/StepDisc'
import { T } from '#/ui/T'

const FIGURE = 72
/** As high as an amount typed (`MoneyFigure`): the panels are alike. */
const ROW = 98
/** The panel's and the card's margins, both sides. */
const AROUND = 64
/** A character's width in the narrow face, at most, in em. */
const CHARACTER = 0.425

/**
 * One value set by its two keys only, as a money card's big figure (#1275,
 * #1691): a share of the key, a margin, what an envelope gives up. The web's
 * `StepFigure`.
 */
export function StepFigure({
  value,
  ...keys
}: StepKeys & {
  /** « 25 % », « 40,00 € ». */
  value: string
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const { gap, room } = useStepRoom()
  // As big as the room between the two keys allows.
  const size = Math.min(
    FIGURE,
    Math.floor((width - AROUND - room) / (value.length * CHARACTER)),
  )
  // « € » is smaller, as beside an amount typed.
  const euros = value.endsWith('€')
  return (
    <View
      style={{
        gap,
        height: ROW,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <StepDisc by={-1} {...keys} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        <T
          size={size}
          weight="figure"
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={1}
          accessibilityLabel={value}
          accessibilityLiveRegion="polite"
        >
          {euros ? value.slice(0, -1).trimEnd() : value}
        </T>
        {euros && (
          <Beside size={size} scale={UNIT_SIZE} text="€" color={theme.muted} />
        )}
      </View>
      <StepDisc by={1} {...keys} />
    </View>
  )
}
