import { currentMonth } from '@capi/shared/calendar'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import {
  NET_WORTH_PERIOD_LABELS,
  NET_WORTH_PERIODS,
  netWorthDeltas,
  pointTitle,
} from '@capi/shared/net-worth'
import type {
  HistoryMonth,
  NetWorthPeriod,
  NetWorthPoint,
} from '@capi/shared/net-worth'
import { periodPill } from '@capi/shared/period'
import type { MonthPeriod } from '@capi/shared/period'
import { router } from 'expo-router'
import {
  FileUp,
  LineChart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { BigFigure } from '#/ui/BigFigure'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { TouchCurve } from '#/ui/TouchCurve'
import { WorthSquares } from './WorthSquares'

/**
 * One change under the figure (the owner, 2026-12-18: three were too much
 * to read): since the month end before, in its colour with its arrow.
 */
function MonthChange({ cents }: { cents: number }) {
  const theme = useTheme()
  const Trend = cents < 0 ? TrendingDown : TrendingUp
  const color =
    cents > 0 ? theme.good : cents < 0 ? theme.bad : theme.foreground
  return (
    <View
      accessible
      accessibilityLabel={`${formatSignedWholeEuros(cents)} sur 1 mois`}
      style={{
        gap: 6,
        marginTop: -6,
        paddingHorizontal: 5,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Trend size={18} color={color} />
      <T size={16.5} weight={600} tabular color={color}>
        {formatSignedWholeEuros(cents)}
      </T>
      <T size={16.5} color={theme.muted}>
        sur 1 mois
      </T>
    </View>
  )
}

/** « 6 mois · 12 mois · Tout » under the curve, the chosen one a blue pill. */
function PeriodKeys({
  period,
  onPick,
}: {
  period: NetWorthPeriod
  onPick: (period: NetWorthPeriod) => void
}) {
  const theme = useTheme()
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Période du graphique"
      style={{ flexDirection: 'row', justifyContent: 'center' }}
    >
      {NET_WORTH_PERIODS.map((key) => {
        const picked = key === period
        return (
          <Press
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            onPress={() => {
              if (picked) return
              haptic.choice()
              onPick(key)
            }}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <View
              style={{
                borderRadius: 18,
                paddingHorizontal: 15,
                paddingVertical: 6,
                backgroundColor: picked ? theme.primary : 'transparent',
              }}
            >
              <T
                size={16.5}
                weight={600}
                color={picked ? theme.onPrimary : theme.muted}
              >
                {NET_WORTH_PERIOD_LABELS[key]}
              </T>
            </View>
          </Press>
        )
      })}
    </View>
  )
}

/**
 * The top of « Patrimoine net » (#1095): the month end's net worth as the
 * page's figure (today's for the month in progress, with how far the data
 * goes), its change over a month, what it is made of as squares, then the
 * month ends as a curve a finger reads, which picks the month, and the
 * period under it.
 */
export function WorthTop({
  series,
  months,
  selected,
  onSelect,
  period,
  onPeriod,
  coverage,
}: {
  series: NetWorthPoint[]
  months: HistoryMonth[]
  selected: NetWorthPoint
  onSelect: (month: string) => void
  period: NetWorthPeriod
  onPeriod: (period: NetWorthPeriod) => void
  coverage: MonthPeriod
}) {
  const today = currentMonth()
  const isCurrent = selected.month === today
  const until = isCurrent
    ? periodPill(coverage, today)?.text.split(' · ')[0]
    : undefined
  const change = netWorthDeltas(months, selected.month).find(
    (delta) => delta.key === 'month',
  )?.cents
  const title = pointTitle(selected.month, isCurrent)
  return (
    <View style={{ gap: 14 }}>
      <BigFigure
        label={until ? `${title} · ${until}` : title}
        value={formatWholeEuros(selected.netWorthCents)}
      >
        {change != null && <MonthChange cents={change} />}
      </BigFigure>
      <WorthSquares month={selected} />
      {series.length < 2 ? (
        <EmptyState icon={LineChart} title="Un seul mois connu">
          <Button
            icon={FileUp}
            label="Importer un relevé"
            onPress={() => {
              haptic.open()
              router.push('/import')
            }}
          />
        </EmptyState>
      ) : (
        <>
          <Card style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
            <TouchCurve
              label="Patrimoine net en fin de mois"
              points={series.map((point) => ({
                cents: point.netWorthCents,
                label: pointTitle(point.month, point.month === today),
              }))}
              active={series.findIndex(
                (point) => point.month === selected.month,
              )}
              // The month under the finger stays picked once it lifts.
              onActive={(index) => {
                if (index !== null) onSelect(series[index].month)
              }}
            />
          </Card>
          <PeriodKeys period={period} onPick={onPeriod} />
        </>
      )}
    </View>
  )
}
