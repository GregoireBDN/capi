import { Lock } from 'lucide-react-native'
import { View } from 'react-native'
import { currentMonth } from '@capi/shared/calendar'
import { monthGap } from '@capi/shared/month-review'
import { periodPill } from '@capi/shared/period'
import type { MonthPeriodDto, MonthReportDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { FigurePill } from '#/ui/BigFigure'
import { T } from '#/ui/T'
import { GapBars } from './GapBars'

/**
 * The month's answer: how far its figures go and whether it is closed, then
 * money in and money out as two bars. Read from the report, so a closed
 * month shows its frozen figures.
 */
export function MonthTop({
  report,
  period,
  closed,
}: {
  report: MonthReportDto
  period: MonthPeriodDto
  closed: boolean
}) {
  const theme = useTheme()
  const pill = periodPill(period, currentMonth())
  return (
    <View accessibilityLabel="Le mois en bref" style={{ gap: 12 }}>
      {(pill || closed) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {pill && <FigurePill fill={pill.fill}>{pill.text}</FigurePill>}
          <View style={{ flex: 1 }} />
          {closed && (
            <View
              style={{
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 6,
                borderRadius: 99,
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: theme.band,
              }}
            >
              <Lock size={14} color={theme.primary} strokeWidth={2.4} />
              <T size={15} weight={600} color={theme.primary}>
                Clôturé
              </T>
            </View>
          )}
        </View>
      )}
      <GapBars {...monthGap(report)} />
    </View>
  )
}
