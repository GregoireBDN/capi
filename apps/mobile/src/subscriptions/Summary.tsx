import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { RecurringPart } from '@capi/shared/recurring-page'
import { useTheme } from '#/lib/theme'
import { ArchFigure } from '#/ui/ArchGauge'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { bandFill } from './BandCard'
import { SECTIONS } from './sections'

/** Each part's section on the page, for its colour and its place. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

/** A tile's name: short, so it stays whole on a small phone. */
const TILE_LABELS = {
  subscriptions: 'Abonnements',
  fixed: 'Charges fixes',
  variable: 'Variables',
} as const

/**
 * The page's answer (#545): what the recurring debits cost each month, under
 * the arch of a half ring of their sections' colours, what that makes in a
 * year, and a tile per section.
 */
export function Summary({
  parts,
  onSection,
}: {
  parts: readonly RecurringPart[]
  /** A tile tapped: the page goes to that section's card. */
  onSection: (key: RecurringPart['key']) => void
}) {
  const theme = useTheme()
  const monthly = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearly = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  const total = Math.max(1, monthly)
  return (
    <View style={{ gap: 18 }}>
      <ArchFigure
        label={`Chaque mois : ${formatWholeEuros(monthly)}, ${formatWholeEuros(yearly)} par an`}
        value={formatWholeEuros(monthly)}
        parts={parts.map((part) => ({
          key: part.key,
          value: part.monthlyCents,
          color: theme[PART_SECTIONS[part.key].tone],
        }))}
      >
        <T
          size={14.5}
          color={theme.muted}
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {`par mois · ${formatWholeEuros(yearly)} par an`}
        </T>
      </ArchFigure>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {parts.map((part) => {
          const section = PART_SECTIONS[part.key]
          const Icon = section.icon
          const share = Math.round((part.monthlyCents / total) * 100)
          return (
            <Press
              key={part.key}
              sink={0.97}
              accessibilityLabel={`${section.title} : ${formatWholeEuros(part.monthlyCents)} par mois, ${share} %`}
              onPress={() => onSection(part.key)}
              style={{
                flex: 1,
                borderRadius: 20,
                padding: 11,
                gap: 9,
                backgroundColor: bandFill(theme[section.tone]),
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#ffffff33',
                  }}
                >
                  <Icon size={17} color="#ffffff" />
                </View>
                <T
                  size={12.5}
                  weight={700}
                  color="#ffffff"
                  tabular
                  allowFontScaling={false}
                >
                  {`${share} %`}
                </T>
              </View>
              <View>
                <T
                  size={13.5}
                  color="#ffffffe6"
                  numberOfLines={1}
                  maxFontSizeMultiplier={TIGHT_TEXT}
                >
                  {TILE_LABELS[part.key]}
                </T>
                <T
                  size={25}
                  color="#ffffff"
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  maxFontSizeMultiplier={TIGHT_TEXT}
                  weight="figure"
                >
                  {formatWholeEuros(part.monthlyCents)}
                </T>
              </View>
            </Press>
          )
        })}
      </View>
    </View>
  )
}
