import { AreaChart, Card, CardContent, EmptyState } from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { LineChartIcon } from 'lucide-react'
import { useState } from 'react'
import type { AccountPerformanceDto } from '#/api/types.gen'
import { historyPoints } from '#/components/account-core'
import { PillChoice, SectionTitle } from '#/components/shared'
import { formatCalendarDate } from '@capi/shared/money'
import {
  chartRanges,
  RANGE_LABELS,
  rangeStart,
  shownRange,
} from '@capi/shared/crypto-account'
import type { Range } from '@capi/shared/crypto-account'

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
  const range = shownRange(ranges, chosen)
  const from = rangeStart(range, today)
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
    // The title above the card and the periods under it on the left, as
    // every curve (the owner, 2026-12-27, #1507).
    <section
      aria-labelledby="crypto-history-title"
      className="min-w-0 space-y-1.5"
    >
      <SectionTitle id="crypto-history-title" title="Évolution" />
      <Card className="min-w-0 py-4">
        <CardContent className="px-4">
          {snapshots.length < 2 ? (
            <EmptyState
              variant="inline"
              icon={<LineChartIcon />}
              title="Courbe dès demain"
            />
          ) : (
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
              height={220}
            />
          )}
        </CardContent>
      </Card>
      {snapshots.length >= 2 && ranges.length > 1 && (
        <PillChoice
          label="Période du graphique"
          className="px-1 pt-1.5"
          value={range}
          options={ranges.map((r) => ({ value: r, label: RANGE_LABELS[r] }))}
          onChange={setChosen}
        />
      )}
    </section>
  )
}
