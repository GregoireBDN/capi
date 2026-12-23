import {
  AnswerFigure,
  Button,
  Card,
  cn,
  EmptyState,
  formatMonthLong,
  formatWholeEuros,
  LineChart,
} from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { LineChartIcon, TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { HistoryMonthDto, MonthPeriodDto } from '#/api/types.gen'
import { PeriodLabelNote } from '#/components/month'
import { PillChoice } from '#/components/shared'
import { TypeSquares } from './TypeSquares'
import { currentMonth } from '@capi/shared/calendar'
import { formatSignedWholeEuros as formatSignedWhole } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import {
  NET_WORTH_PERIOD_LABELS,
  NET_WORTH_PERIODS,
  netWorthDeltas,
} from './net-worth'
import type { NetWorthDelta, NetWorthPeriod, NetWorthPoint } from './net-worth'

const CHART_HEIGHT = 240

const CONFIG = {
  netWorthCents: { label: 'Patrimoine net', color: 'var(--chart-savings)' },
} satisfies ChartConfig

const shortMonthYear = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

/** `2026-10` → "oct. 2026". */
function formatShortMonth(month: string): string {
  const [year, monthNumber] = month.split('-').map(Number)
  return shortMonthYear.format(new Date(Date.UTC(year, monthNumber - 1, 1)))
}

/**
 * What the selected point is: today's figure for the month in progress
 * ("Aujourd’hui"), else the month end ("Fin octobre 2026").
 */
export function pointTitle(month: string, isCurrent: boolean): string {
  return isCurrent ? 'Aujourd’hui' : `Fin ${formatMonthLong(month)}`
}

/**
 * One change under the figure (the owner, 2026-12-18: three were too much
 * to read): since the month end before, in its colour with its arrow; the
 * month it is measured from for screen readers.
 */
function MonthChange({ delta }: { delta: NetWorthDelta | undefined }) {
  if (!delta || delta.cents === null) return null
  const Trend = delta.cents < 0 ? TrendingDownIcon : TrendingUpIcon
  return (
    <p className="-mt-2 flex items-center gap-1.5 text-sm whitespace-nowrap">
      <span
        className={cn(
          'inline-flex items-center gap-1 font-semibold tabular-nums',
          delta.cents > 0 && 'text-chart-delta-good',
          delta.cents < 0 && 'text-chart-delta-bad',
        )}
      >
        <Trend aria-hidden className="size-[1.1em]" />
        {formatSignedWhole(delta.cents)}
      </span>
      <span className="text-muted-foreground">
        sur 1 mois
        <span className="sr-only">
          , depuis fin {formatShortMonth(delta.since)}
        </span>
      </span>
    </p>
  )
}

/**
 * The chart's periods as the dashboard's « Patrimoine » (the owner's
 * « C · Pastille bleue »): centred under the curve, the chosen one a blue
 * pill.
 */
function PeriodPills({
  value,
  onChange,
}: {
  value: NetWorthPeriod
  onChange: (period: NetWorthPeriod) => void
}) {
  return (
    <PillChoice
      label="Période du graphique"
      className="justify-center"
      value={value}
      options={NET_WORTH_PERIODS.map((period) => ({
        value: period,
        label: NET_WORTH_PERIOD_LABELS[period],
      }))}
      onChange={onChange}
    />
  )
}

/**
 * The top of the page in E (#1095): the selected month end's net worth as
 * the page's big figure, on the page (today's for the month in progress,
 * with how far the data goes), its change over a month under it (the
 * month itself and its ‹ › are in the page title, like Bilan), what it is
 * made of as squares (« H · Les carrés »);
 * then only the curve in a card (tap a month to select it) and the period
 * switch under it, on the page, as on the dashboard's « Patrimoine ».
 */
export function HistoryTop({
  series,
  months,
  selected,
  onSelect,
  period,
  onPeriodChange,
  coverage,
}: {
  series: NetWorthPoint[]
  months: HistoryMonthDto[]
  selected: NetWorthPoint
  onSelect: (month: string) => void
  period: NetWorthPeriod
  onPeriodChange: (period: NetWorthPeriod) => void
  coverage: MonthPeriodDto
}) {
  const isCurrent = selected.month === currentMonth()
  const first = series[0].month
  const last = series[series.length - 1].month

  return (
    <div className="min-w-0 space-y-3">
      <AnswerFigure
        role="status"
        className="px-1"
        label={
          <>
            {pointTitle(selected.month, isCurrent)}
            {isCurrent && <PeriodLabelNote period={coverage} />}
          </>
        }
        value={formatWholeEuros(selected.netWorthCents)}
      >
        <MonthChange
          delta={netWorthDeltas(months, selected.month).find(
            (delta) => delta.key === 'month',
          )}
        />
      </AnswerFigure>
      <TypeSquares month={selected} />
      {series.length < 2 ? (
        <EmptyState
          variant="inline"
          icon={<LineChartIcon />}
          title="Un seul mois connu"
          actions={
            <Button asChild>
              <Link to={ROUTES.import}>Importer un relevé</Link>
            </Button>
          }
        />
      ) : (
        <>
          <Card className="min-w-0 px-3 pt-4 pb-3">
            <LineChart
              data={series}
              index="month"
              indexLabel="Mois"
              indexScale="time"
              config={CONFIG}
              height={CHART_HEIGHT}
              valueFormatter={formatWholeEuros}
              tooltipIndexFormatter={formatMonthLong}
              label={`Patrimoine net en fin de mois, de ${formatMonthLong(first)} à ${formatMonthLong(last)}`}
              dataTable="details"
              selectedIndex={selected.month}
              onSelectIndex={onSelect}
            />
          </Card>
          <PeriodPills value={period} onChange={onPeriodChange} />
        </>
      )}
    </div>
  )
}
