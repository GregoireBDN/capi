import {
  AreaChart,
  Card,
  CardContent,
  EmptyState,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { LineChartIcon } from 'lucide-react'
import { useState } from 'react'
import type { AccountPerformanceDto } from '#/api/types.gen'
import { historyPoints } from '#/components/account-core'
import { DashboardCardHeader } from '#/components/shared'
import { formatCalendarDate } from '@capi/shared/money'
import { chartRanges, monthsBefore, RANGE_LABELS } from './wallet-assets'
import type { Range } from './wallet-assets'

const chartConfig = {
  value: { label: 'Valeur', color: 'var(--chart-1)' },
} satisfies ChartConfig

const investedChartConfig = {
  ...chartConfig,
  contributions: { label: 'Investi', color: 'var(--chart-2)' },
} satisfies ChartConfig

/**
 * The wallet's value over time (#366): one value per day, written by the
 * daily close, then today's live value. Read only: a value comes from the
 * holdings and the prices, never typed.
 */
export function CryptoHistory({
  performance,
  today,
  label = 'Valeur du wallet',
}: {
  performance: AccountPerformanceDto
  today: string
  /** The chart's accessible name. */
  label?: string
}) {
  const snapshots = historyPoints(performance)
  const ranges = chartRanges(snapshots, today)
  const [chosen, setChosen] = useState<Range>('1y')
  const range: Range = ranges.includes(chosen)
    ? chosen
    : (ranges.find((r) => r !== 'all') ?? 'all')
  const from =
    range === '6m'
      ? monthsBefore(today, 6)
      : range === '1y'
        ? monthsBefore(today, 12)
        : ''
  const shown = snapshots.filter((snapshot) => snapshot.date >= from)
  // The coins' cost at each value (#296), from the linked movements.
  const invested = new Map(
    performance.contributionsHistory.map((point) => [
      point.date,
      point.contributionsCents,
    ]),
  )
  const withInvested =
    performance.contributionsCents !== null &&
    [...invested.values()].some((cents) => cents !== null)

  return (
    <Card role="region" aria-label="Évolution" className="min-w-0">
      <DashboardCardHeader title="Évolution" />
      <CardContent className="space-y-3">
        {snapshots.length < 2 ? (
          <EmptyState
            variant="inline"
            icon={<LineChartIcon />}
            title="Courbe dès demain"
          />
        ) : (
          <>
            {ranges.length > 1 && (
              <SegmentedControl
                aria-label="Période"
                value={range}
                onValueChange={setChosen}
                fullWidth
              >
                {ranges.map((r) => (
                  <SegmentedControlItem key={r} value={r}>
                    {RANGE_LABELS[r]}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            )}
            <AreaChart
              data={shown.map((snapshot) => ({
                date: snapshot.date,
                value: snapshot.valueCents,
                ...(withInvested && {
                  contributions: invested.get(snapshot.date) ?? null,
                }),
              }))}
              index="date"
              config={withInvested ? investedChartConfig : chartConfig}
              indexScale="time"
              tooltipIndexFormatter={formatCalendarDate}
              indexLabel="Date"
              label={label}
              height={200}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}

/* ---------------------------------------------------------------------------
 * Keys and tokens: one screen each
 * ------------------------------------------------------------------------- */
