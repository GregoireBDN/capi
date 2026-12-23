import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { View } from 'react-native'
import { formatShortMonth } from '@capi/shared/calendar'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { historyQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type {
  DashboardHistoryDto,
  DashboardOverviewDto,
  DashboardWidgetDto,
} from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { Card } from '#/ui/Card'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'
import type { CurvePoint } from '#/ui/TouchCurve'

/** Past month ends of the chosen accounts, then today's figure. */
function pointsOf(
  history: DashboardHistoryDto | undefined,
  overview: DashboardOverviewDto,
  accountIds: string[] | null,
): CurvePoint[] {
  const past = (history?.months.slice(0, -1) ?? []).flatMap((month) => {
    const mine = month.accounts.filter((a) => accountIds?.includes(a.accountId))
    const cents =
      accountIds === null
        ? month.netWorthCents
        : mine.length > 0
          ? mine.reduce((sum, a) => sum + a.balanceCents, 0)
          : null
    return cents === null
      ? []
      : [{ cents, label: `Fin ${formatShortMonth(month.month)}` }]
  })
  const now =
    accountIds === null
      ? overview.netWorth.totalCents
      : overview.accounts
          .filter((a) => accountIds.includes(a.id))
          .reduce((sum, a) => sum + (a.balanceCents ?? 0), 0)
  return [...past, { cents: now, label: 'Aujourd’hui' }]
}

/** « Patrimoine »: a finger on the curve changes the big figure. */
export function NetWorthSection({
  overview,
  widget,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
}) {
  const theme = useTheme()
  const { data } = useQuery(historyQuery)
  const [active, setActive] = useState<number | null>(null)
  const points = pointsOf(data, overview, widget.accountIds)
  const shown = points[active ?? points.length - 1] ?? points[points.length - 1]
  const gain = shown.cents - points[0].cents
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>Patrimoine</SectionTitle>
      <BigFigure
        value={formatWholeEuros(shown.cents)}
        aside={
          <View style={{ alignItems: 'flex-end' }}>
            {points.length > 1 && (
              <T
                weight={600}
                tabular
                color={gain >= 0 ? theme.good : theme.bad}
              >
                {formatSignedWholeEuros(gain)}
              </T>
            )}
            <T size={16.5} weight={500} color={theme.muted}>
              {shown.label}
            </T>
          </View>
        }
      />
      {points.length > 2 && (
        <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
          <TouchCurve
            label="Patrimoine en fin de mois"
            points={points}
            active={active}
            onActive={setActive}
          />
        </Card>
      )}
    </View>
  )
}
