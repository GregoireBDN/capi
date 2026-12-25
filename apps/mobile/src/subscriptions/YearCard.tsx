import { CalendarRange, ChevronRight } from 'lucide-react-native'
import { useWindowDimensions, View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import type { YearAhead } from '@capi/shared/year-ahead'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'

/** The lowest bar of a charged month, so it still shows. */
const LEAST = 0.18
const BARS = 30
/** A phone this narrow drops the disc: the title keeps its room. */
const NARROW = 360

/**
 * The way into « L'année qui vient » (#1250) under Abonnements' total: the
 * year's quarterly and yearly charges, a small bar per month. Not shown
 * while no such charge is followed.
 */
export function YearCard({
  year,
  onPress,
}: {
  year: YearAhead
  onPress: () => void
}) {
  const theme = useTheme()
  const { width } = useWindowDimensions()
  const max = Math.max(1, ...year.months.map((month) => month.totalCents))
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={`L’année qui vient : ${formatWholeEuros(year.totalCents)}`}
        onPress={onPress}
        style={{
          minHeight: 76,
          gap: 13,
          paddingVertical: 12,
          paddingLeft: 14,
          paddingRight: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {width > NARROW && (
          <Disc icon={CalendarRange} color={theme.expense} size={40} />
        )}
        <View style={{ flex: 1, gap: 7 }}>
          <View
            style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}
          >
            <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
              L’année qui vient
            </T>
            <T
              weight={600}
              tabular
              numberOfLines={1}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {formatWholeEuros(year.totalCents)}
            </T>
          </View>
          <View
            style={{
              height: BARS,
              gap: 3,
              flexDirection: 'row',
              alignItems: 'flex-end',
            }}
          >
            {year.months.map(({ month, totalCents }) => (
              <View
                key={month}
                style={{
                  flex: 1,
                  borderRadius: 2,
                  height:
                    totalCents > 0
                      ? Math.max(LEAST, totalCents / max) * BARS
                      : 3,
                  backgroundColor: totalCents > 0 ? theme.expense : theme.track,
                }}
              />
            ))}
          </View>
        </View>
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}
