import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { RecurringPart } from '@capi/shared/recurring-page'
import { textOn, useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { SECTIONS } from './sections'

/** Each part's list on the page. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

const HEIGHT = 52
const GAP = 4
/** The bar's own round ends, softer between two parts. */
const END = 18
const INNER = 12
const TEXT = 17
/** Around an amount: its icon and the padding. */
const AROUND = 46
/** A character's width at most, in em. */
const CHARACTER = 0.55
/** The page's margins. */
const PAGE = 48

/**
 * The page's answer (#545, redrawn by #1878): what the recurring debits
 * cost each month, what that makes in a year, and one thick bar cut into
 * the sections.
 */
export function Summary({
  parts,
  onSection,
}: {
  parts: readonly RecurringPart[]
  /** A part tapped: the page goes to that section's list. */
  onSection: (key: RecurringPart['key']) => void
}) {
  const monthly = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearly = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  return (
    <BigFigure
      label="Chaque mois"
      value={formatWholeEuros(monthly)}
      beside={`${formatWholeEuros(yearly)} par an`}
    >
      {/* The biggest first: the bar reads from what weighs the most. */}
      <SectionBar
        parts={[...parts].sort((a, b) => b.monthlyCents - a.monthlyCents)}
        onSection={onSection}
      />
    </BigFigure>
  )
}

/**
 * The thick bar (#1878, the owner: « une grosse barre avec les chiffres à
 * l'intérieur plutôt qu'une légende »): each section in its colour with its
 * icon and its amount, a tap going to its list. The web's is in
 * `RecurringSummary`.
 */
function SectionBar({
  parts,
  onSection,
}: {
  parts: readonly RecurringPart[]
  onSection: (key: RecurringPart['key']) => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const roomOf = (text: string) => text.length * TEXT * CHARACTER + AROUND
  const asked = parts.reduce(
    (sum, { monthlyCents }) => sum + roomOf(formatWholeEuros(monthlyCents)),
    0,
  )
  // Smaller only when the amounts do not all hold, on a narrow phone.
  const room = width - PAGE - GAP * (parts.length - 1)
  const shrink = Math.min(1, room / asked)
  return (
    <View style={{ height: HEIGHT, flexDirection: 'row', gap: GAP }}>
      {parts.map(({ key, monthlyCents }, index) => {
        const { title, tone, icon: Icon } = PART_SECTIONS[key]
        const amount = formatWholeEuros(monthlyCents)
        const color = theme[tone]
        const ink = textOn(color, theme)
        const left = index === 0 ? END : INNER
        const right = index === parts.length - 1 ? END : INNER
        return (
          <Press
            key={key}
            accessibilityLabel={`${title} : ${amount} par mois`}
            onPress={() => onSection(key)}
            style={{
              flexGrow: monthlyCents,
              flexBasis: 0,
              minWidth: roomOf(amount) * shrink,
              gap: 6 * shrink,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              borderTopLeftRadius: left,
              borderBottomLeftRadius: left,
              borderTopRightRadius: right,
              borderBottomRightRadius: right,
              backgroundColor: color,
            }}
          >
            <Icon size={20 * shrink} color={ink} />
            <T
              size={TEXT * shrink}
              weight={600}
              tabular
              color={ink}
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {amount}
            </T>
          </Press>
        )
      })}
    </View>
  )
}
