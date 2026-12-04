import { Card, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon, TriangleAlertIcon } from 'lucide-react'
import type { MonthReviewDto } from '#/api/types.gen'
import { formatWholeEuros } from '#/lib/money'
import { formatShortDay } from '#/lib/period'
import { ROUTES } from '#/lib/routes'
import { SeeLink } from './DashboardCardHeader'
import { formatMonthName } from './DashboardTodos'
import { ForecastPath } from './ForecastCard'
import { budgetPace, daysInMonth } from './glance'
import type { Pace } from './glance'

/**
 * The day the month's spending is read to: the last day its bank data
 * covers while it is partial (like for like: the pace of the days known),
 * none while it is empty, else today.
 */
export function readDay(review: MonthReviewDto, today: string): number {
  const { period } = review
  if (period.status === 'partial' && period.throughDay !== null) {
    return period.throughDay
  }
  if (period.status === 'empty') return 0
  return Number(today.slice(8, 10))
}

/**
 * The dashboard's main card (#405, the owner's direction « A. À faire,
 * puis un chiffre »): what is left to spend this month in large, against an
 * even pace read up to the day the data goes to, how far the data goes
 * (in the warning tone once it is stale), then the end of the month as a
 * row opening the forecast.
 */
export function GlanceCard({
  review,
  today,
  dataUntil,
  stale,
  rows = ['forecast'],
}: {
  /** The current month's review. */
  review: MonthReviewDto
  today: string
  /** The latest bank data (`GET /coverage`). */
  dataUntil: string | null
  stale: boolean
  /** The rows under the figure (#495): « Fin de mois » by default. */
  rows?: readonly 'forecast'[]
}) {
  const { budget } = review
  const month = formatMonthName(review.month)
  const days = daysInMonth(review.month)
  const day = readDay(review, today)
  const pace = budgetPace({
    targetCents: budget.targetCents,
    spentCents: budget.spentCents,
    day,
    daysInMonth: days,
  })
  // The days still to come after the last one known, and what is left
  // for each of them (none once spent past the target or on the last day).
  const daysLeft = days - day
  const perDay =
    !pace.over && daysLeft > 0
      ? Math.floor(pace.leftCents / daysLeft / 100) * 100
      : null
  const year = today.slice(0, 4)

  return (
    <Card className="min-w-0 gap-2 px-2 pt-3 pb-2">
      <section aria-label="Reste à dépenser" className="space-y-2 px-2 pb-1">
        {budget.budgetCount === 0 ? (
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-muted-foreground text-sm">
              Pas de budget pour {month}.
            </p>
            <SeeLink label="Fixer un budget" to={ROUTES.budget} />
          </div>
        ) : (
          // The whole figure opens Budget, where each category stands.
          <Link
            to={ROUTES.budget}
            className="hover:bg-muted/40 focus-visible:ring-ring -mx-2 block space-y-2 rounded-lg px-2 py-1 outline-none focus-visible:ring-2"
          >
            {/* « Reste · novembre » keeps its words: the data note goes
                under it when both don't fit (320px, #684). */}
            <span className="text-muted-foreground flex min-h-6 flex-wrap items-center justify-between gap-x-3 text-xs">
              <span className="break-normal">
                {pace.over ? 'Dépassé' : 'Reste'} · {month}
              </span>
              <span className="flex items-center gap-2">
                <DataNote dataUntil={dataUntil} stale={stale} year={year} />
                <ChevronRightIcon aria-hidden className="size-4 shrink-0" />
              </span>
            </span>
            {/* « B. Deux chiffres » (#495): what is left in large, what
                that leaves per day for the days still to come beside it. */}
            {/* The figure per day goes under when both don't fit (320px,
                #684). */}
            <span className="flex flex-wrap items-end gap-x-8">
              <span
                data-testid="left-to-spend"
                className={cn(
                  'text-[2rem] leading-tight font-semibold tracking-tight whitespace-nowrap tabular-nums',
                  pace.over && 'text-chart-delta-bad',
                )}
              >
                {formatWholeEuros(Math.abs(pace.leftCents))}
              </span>
              {perDay !== null && (
                <span data-testid="per-day" className="pb-1 leading-tight">
                  <span className="block text-lg font-semibold whitespace-nowrap tabular-nums">
                    {formatWholeEuros(perDay)}
                  </span>
                  <span className="text-muted-foreground block text-xs whitespace-nowrap">
                    par jour · {daysLeft} j
                  </span>
                </span>
              )}
            </span>
            <MonthVsBudget
              day={day}
              days={days}
              spentCents={budget.spentCents}
              targetCents={budget.targetCents}
              pace={pace}
            />
          </Link>
        )}
        {budget.budgetCount === 0 && (
          <span className="text-muted-foreground flex text-xs">
            <DataNote dataUntil={dataUntil} stale={stale} year={year} />
          </span>
        )}
      </section>
      {rows.includes('forecast') && (
        <div className="space-y-0.5 pt-1.5">
          <ForecastPath />
        </div>
      )}
    </Card>
  )
}

/**
 * One labelled bar of « Mois vs budget »: its label, the bar, the share in
 * whole percent. Spans: it sits inside the link to Budget.
 */
function ShareBar({
  label,
  share,
  barClassName,
  valueText,
}: {
  label: string
  share: number
  barClassName: string
  valueText: string
}) {
  const percent = Math.round(share * 100)
  return (
    <span className="contents">
      <span className="text-muted-foreground">{label}</span>
      <span
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={valueText}
        className="bg-muted relative block h-2 rounded-full"
      >
        <span
          className={cn('absolute inset-y-0 left-0 rounded-full', barClassName)}
          style={{ width: `${Math.min(share, 1) * 100}%` }}
        />
      </span>
      <span className="text-right font-medium whitespace-nowrap tabular-nums">
        {percent} %
      </span>
    </span>
  )
}

/**
 * « Mois vs budget » (#495, the owner's « B »; a mark on one bar read as a
 * mystery line): how much of the month is gone (to the day the data goes
 * to) over how much of the budget is spent. A budget bar shorter than the
 * month's is on pace: green, orange ahead of it, red once over.
 */
function MonthVsBudget({
  day,
  days,
  spentCents,
  targetCents,
  pace,
}: {
  day: number
  days: number
  spentCents: number
  targetCents: number
  pace: Pace
}) {
  const spent = targetCents > 0 ? spentCents / targetCents : 0
  return (
    // One grid for both bars, so they start and end at the same place.
    <span className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 text-xs">
      <ShareBar
        label="Mois"
        share={days > 0 ? day / days : 0}
        barClassName="bg-muted-foreground/50"
        valueText={`Jour ${day} sur ${days}`}
      />
      <ShareBar
        label="Budget"
        share={spent}
        barClassName={
          pace.state === 'over'
            ? 'bg-chart-over'
            : pace.state === 'ahead'
              ? 'bg-chart-warning'
              : 'bg-chart-delta-good'
        }
        valueText={`${formatWholeEuros(spentCents)} dépensés sur ${formatWholeEuros(targetCents)}`}
      />
    </span>
  )
}

/**
 * How far the figures go, beside the title: « au 19 nov. », or as a
 * warning chip once the data is stale.
 */
function DataNote({
  dataUntil,
  stale,
  year,
}: {
  dataUntil: string | null
  stale: boolean
  year: string
}) {
  if (dataUntil === null) return null
  return (
    <span
      data-testid="data-until"
      className={cn(
        'flex items-center gap-1 whitespace-nowrap',
        stale &&
          'bg-warning/15 text-warning-foreground dark:text-warning rounded-full px-2 py-0.5 font-medium',
      )}
    >
      {stale && <TriangleAlertIcon aria-hidden className="size-3 shrink-0" />}
      <span className="sr-only">{stale ? 'Chiffres' : 'À jour'}</span> au{' '}
      {formatShortDay(dataUntil, year)}
    </span>
  )
}
