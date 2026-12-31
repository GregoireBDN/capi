import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { RecurringPart } from '@capi/shared/recurring-page'
import { deep, PALE, useTheme } from '#/lib/theme'
import type { Theme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Press } from '#/ui/Press'
import { SplitBar } from '#/ui/SplitBar'
import { T, TIGHT_TEXT } from '#/ui/T'
import { SECTIONS } from './sections'

/** Each part's list on the page. */
const PART_SECTIONS = {
  subscriptions: SECTIONS.subscription,
  fixed: SECTIONS.fixed,
  variable: SECTIONS.variable,
} as const

/** Each part's shade of the one blue: full, pale, deep. */
const shadeOf = (key: RecurringPart['key'], theme: Theme) => ({
  color: key === 'variable' ? deep(theme.primary) : theme.primary,
  fill: key === 'subscriptions' ? ('pale' as const) : ('solid' as const),
})

const DOT = 12

/**
 * The page's answer (#545, redrawn by #1878): what the recurring debits
 * cost each month, what that makes in a year, and one bar cut into the
 * sections, each name leading to its list.
 */
export function Summary({
  parts,
  onSection,
}: {
  parts: readonly RecurringPart[]
  /** A name tapped: the page goes to that section's list. */
  onSection: (key: RecurringPart['key']) => void
}) {
  const theme = useTheme()
  const monthly = parts.reduce((sum, part) => sum + part.monthlyCents, 0)
  const yearly = parts.reduce((sum, part) => sum + part.yearlyCents, 0)
  // The biggest first: the bar reads from what weighs the most.
  const sorted = [...parts].sort((a, b) => b.monthlyCents - a.monthlyCents)
  return (
    <BigFigure
      label="Chaque mois"
      value={formatWholeEuros(monthly)}
      beside={`${formatWholeEuros(yearly)} par an`}
    >
      <View style={{ paddingHorizontal: 5, gap: 10 }}>
        <SplitBar
          height={16}
          parts={sorted.map(({ key, monthlyCents }) => ({
            key,
            value: monthlyCents,
            ...shadeOf(key, theme),
          }))}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 22 }}>
          {sorted.map(({ key, monthlyCents }) => {
            const { color, fill } = shadeOf(key, theme)
            const { title } = PART_SECTIONS[key]
            const amount = formatWholeEuros(monthlyCents)
            return (
              <Press
                key={key}
                accessibilityLabel={`${title} : ${amount} par mois`}
                onPress={() => onSection(key)}
                style={{
                  minHeight: 44,
                  gap: 7,
                  flexDirection: 'row',
                }}
              >
                <View
                  style={{
                    width: DOT,
                    height: DOT,
                    borderRadius: DOT / 2,
                    marginTop: 5,
                    backgroundColor: color,
                    opacity: fill === 'pale' ? PALE : 1,
                  }}
                />
                <View>
                  <T
                    size={15.5}
                    color={theme.muted}
                    maxFontSizeMultiplier={TIGHT_TEXT}
                  >
                    {title}
                  </T>
                  <T
                    size={18}
                    weight={600}
                    tabular
                    maxFontSizeMultiplier={TIGHT_TEXT}
                  >
                    {amount}
                  </T>
                </View>
              </Press>
            )
          })}
        </View>
      </View>
    </BigFigure>
  )
}
