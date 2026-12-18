import {
  AnswerFigure,
  Button,
  Card,
  cn,
  EmptyState,
  formatMonthLong,
  formatWholeEuros,
  LineChart,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import type { ChartConfig } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ChevronLeftIcon, ChevronRightIcon, LineChartIcon } from 'lucide-react'
import type { HistoryMonthDto, MonthPeriodDto } from '#/api/types.gen'
import { PeriodLabelNote } from '#/components/month'
import { currentMonth } from '#/lib/calendar'
import { formatSignedWholeEuros as formatSignedWhole } from '#/lib/money'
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

const DELTA_LABELS: Record<NetWorthDelta['key'], string> = {
  month: 'Sur 1 mois',
  year: 'Sur 12 mois',
  yearStart: 'Depuis janv.',
}

/**
 * What the selected point is: today's figure for the month in progress
 * ("Aujourd’hui"), else the month end ("Fin octobre 2026").
 */
export function pointTitle(month: string, isCurrent: boolean): string {
  return isCurrent ? 'Aujourd’hui' : `Fin ${formatMonthLong(month)}`
}

/**
 * The three changes, side by side on the page under the figure: a word and
 * the change, the month it is measured from for screen readers.
 */
function Deltas({ deltas }: { deltas: NetWorthDelta[] }) {
  return (
    // Sized on the row: three changes fit a 320px phone.
    <div className="@container">
      <dl className="grid grid-cols-3 gap-2">
        {deltas.map((delta) => (
          <div key={delta.key} className="min-w-0">
            <dt className="text-muted-foreground text-[0.75rem] leading-snug">
              {DELTA_LABELS[delta.key]}
              <span className="sr-only">
                , depuis fin {formatShortMonth(delta.since)}
              </span>
            </dt>
            <dd
              className={cn(
                'text-[min(0.875rem,6.2cqi)] font-semibold whitespace-nowrap tabular-nums',
                delta.cents !== null &&
                  delta.cents > 0 &&
                  'text-chart-delta-good',
                delta.cents !== null &&
                  delta.cents < 0 &&
                  'text-chart-delta-bad',
              )}
            >
              {delta.cents === null ? (
                <span className="text-muted-foreground font-normal">
                  <span aria-hidden>—</span>
                  <span className="sr-only">Pas de donnée</span>
                </span>
              ) : (
                formatSignedWhole(delta.cents)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** ‹ › beside the figure: one month end back or forward. */
function MonthSteps({
  position,
  count,
  onStep,
}: {
  position: number
  count: number
  onStep: (offset: -1 | 1) => void
}) {
  return (
    <span className="flex gap-2">
      <Button
        variant="secondary"
        iconOnly
        aria-label="Mois précédent"
        disabled={position <= 0}
        onClick={() => onStep(-1)}
      >
        <ChevronLeftIcon />
      </Button>
      <Button
        variant="secondary"
        iconOnly
        aria-label="Mois suivant"
        disabled={position >= count - 1}
        onClick={() => onStep(1)}
      >
        <ChevronRightIcon />
      </Button>
    </span>
  )
}

/**
 * The top of the page in E (#1095): the selected month end's net worth as
 * the page's big figure, on the page (today's for the month in progress,
 * with how far the data goes), ‹ › beside it, its three changes under it;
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
  const position = series.findIndex((point) => point.month === selected.month)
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
        aside={
          <MonthSteps
            position={position}
            count={series.length}
            onStep={(offset) => onSelect(series[position + offset].month)}
          />
        }
      >
        <Deltas deltas={netWorthDeltas(months, selected.month)} />
      </AnswerFigure>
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
          {/* Three labels on a 320px phone: sized on the row's width. */}
          <div className="@container px-1">
            <SegmentedControl
              fullWidth
              aria-label="Période du graphique"
              value={period}
              onValueChange={onPeriodChange}
            >
              {NET_WORTH_PERIODS.map((item) => (
                <SegmentedControlItem
                  key={item}
                  value={item}
                  className="px-1.5 text-[min(0.875rem,7cqi)]"
                >
                  {NET_WORTH_PERIOD_LABELS[item]}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        </>
      )}
    </div>
  )
}
