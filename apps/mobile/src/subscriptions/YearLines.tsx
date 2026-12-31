import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { SECTION_TONES } from '@capi/shared/tones'
import { yearLines } from '@capi/shared/year-ahead'
import type { YearAhead } from '@capi/shared/year-ahead'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { SplitBar } from '#/ui/SplitBar'
import { T, TIGHT_TEXT } from '#/ui/T'

/** The shortest bar of a charged month, so it still shows. */
const LEAST = 0.04
const BAR = 14

/**
 * « L'année qui vient » (#1250) on Abonnements, one line a charged month
 * (#1878, the owner: the twelve small bars were squashed): the month, who
 * takes it, how much, and its bar across the card, in its sections'
 * colours. A line opens the year's
 * page on its month, the title the page itself. Not shown while no
 * quarterly or yearly charge is followed.
 */
export function YearLines({
  year,
  onOpen,
}: {
  year: YearAhead
  onOpen: (month?: string) => void
}) {
  const theme = useTheme()
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        pill={formatWholeEuros(year.totalCents)}
        onOpen={() => onOpen()}
      >
        L’année qui vient
      </SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {yearLines(year).map(
          ({ month, name, who, totalCents, share, parts }) => (
            <Press
              key={month}
              sink={0.98}
              accessibilityLabel={`${name}, ${formatWholeEuros(totalCents)}, ${who}`}
              onPress={() => onOpen(month)}
              style={{
                minHeight: 62,
                gap: 9,
                paddingVertical: 11,
                paddingHorizontal: 14,
              }}
            >
              <View
                style={{ flexDirection: 'row', alignItems: 'baseline', gap: 9 }}
              >
                <T weight={500} numberOfLines={1}>
                  {name}
                </T>
                <T
                  size={16}
                  color={theme.muted}
                  numberOfLines={1}
                  style={{ flex: 1 }}
                >
                  {who}
                </T>
                <T
                  weight={600}
                  tabular
                  numberOfLines={1}
                  maxFontSizeMultiplier={TIGHT_TEXT}
                >
                  {formatWholeEuros(totalCents)}
                </T>
              </View>
              <View
                style={{
                  borderRadius: BAR / 2,
                  backgroundColor: mix(theme.primary, theme.card, 0.1),
                }}
              >
                <View style={{ width: `${Math.max(LEAST, share) * 100}%` }}>
                  <SplitBar
                    joined
                    height={BAR}
                    parts={parts.map(({ key, value }) => ({
                      key,
                      value,
                      color: theme[SECTION_TONES[key]],
                    }))}
                  />
                </View>
              </View>
            </Press>
          ),
        )}
      </Card>
    </View>
  )
}
