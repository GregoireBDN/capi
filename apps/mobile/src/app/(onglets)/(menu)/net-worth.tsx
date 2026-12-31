import { currentMonth } from '@capi/shared/calendar'
import {
  DEFAULT_NET_WORTH_PERIOD,
  NET_WORTH_HISTORY_MONTHS,
  NET_WORTH_PERIODS,
  netWorthSeries,
} from '@capi/shared/net-worth'
import type { NetWorthPeriod } from '@capi/shared/net-worth'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileUp, Landmark, LineChart } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { WorthBreakdown } from '#/accounts/WorthBreakdown'
import { WorthTop } from '#/accounts/WorthTop'
import { haptic } from '#/lib/haptics'
import { yearOf } from '#/lib/months'
import { historyQuery, overviewQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { askMonth } from '#/ui/ask-month'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { MonthBar } from '#/ui/Months'
import { Pinned } from '#/nav/head-slot'
import { radii } from '#/lib/tokens'

const isPeriod = (value: unknown): value is NetWorthPeriod =>
  NET_WORTH_PERIODS.some((period) => period === value)

/**
 * « Patrimoine net »: the net worth at each month end (6 months, 12 months
 * or all, up to five years), any of them picked on the curve or by the
 * month's ‹ ›, its change and what it is made of, account by account. The
 * curve stops at the month the data stops in, so a month not imported yet
 * never shows as a flat point. `?period=6m|all` is the web's own.
 */
export default function NetWorth() {
  const params = useLocalSearchParams<{ period?: string }>()
  const period = isPeriod(params.period)
    ? params.period
    : DEFAULT_NET_WORTH_PERIOD
  const overview = useQuery(overviewQuery)
  const history = useQuery(historyQuery)
  const [picked, setPicked] = useState<string>()

  const header = (
    <PageHeader
      title="Patrimoine net"
      icon={LineChart}
      back={{ label: 'Patrimoine', href: '/accounts' }}
    />
  )
  const failed = [overview, history].find(
    (query) => query.isError && !query.data,
  )
  if (failed)
    return (
      <LoadError
        error={failed.error}
        busy={overview.isFetching || history.isFetching}
        onRetry={() =>
          void Promise.all([overview.refetch(), history.refetch()])
        }
      />
    )
  if (!overview.data || !history.data)
    return (
      <Screen>
        {header}
        <Loading />
      </Screen>
    )

  // The web reads five years: the same months, whatever else read more.
  const months = history.data.months.slice(-NET_WORTH_HISTORY_MONTHS)
  const coverage = overview.data.period
  const series = netWorthSeries(months, coverage.month, period)
  const selected =
    series.find((point) => point.month === picked) ?? series.at(-1)
  if (!selected)
    return (
      <Screen>
        {header}
        <EmptyState icon={Landmark} title="Pas encore de solde connu">
          <Button
            icon={FileUp}
            label="Importer un relevé"
            onPress={() => {
              haptic.open()
              router.push('/import')
            }}
          />
        </EmptyState>
      </Screen>
    )

  const first = series[0].month
  const last = series[series.length - 1].month
  // A month outside the curve picks its nearest end.
  const select = (month: string) =>
    setPicked(month < first ? first : month > last ? last : month)
  return (
    <Screen>
      {header}
      <Pinned>
        <MonthBar
          month={selected.month}
          max={last}
          onChange={select}
          onOpen={() =>
            askMonth({
              month: selected.month,
              current: currentMonth(),
              max: last,
              firstYear: yearOf(first),
              withData: new Set(series.map((point) => point.month)),
              onPick: select,
            })
          }
        />
      </Pinned>
      <WorthTop
        series={series}
        months={months}
        selected={selected}
        onSelect={setPicked}
        period={period}
        onPeriod={(next) =>
          router.setParams({
            period: next === DEFAULT_NET_WORTH_PERIOD ? undefined : next,
          })
        }
        coverage={coverage}
      />
      <WorthBreakdown point={selected} accounts={overview.data.accounts} />
    </Screen>
  )
}

/** Three grey cards while the history is read. */
function Loading() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {[110, 230, 200].map((height) => (
        <View
          key={height}
          style={{
            height,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}
