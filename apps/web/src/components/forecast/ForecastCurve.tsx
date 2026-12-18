import { AnswerFigure, cn } from '@capi/ui'
import { useState } from 'react'
import type { PointerEvent } from 'react'
import type { ForecastDto } from '#/api/types.gen'
import { formatShortDay } from '#/components/subscriptions'
import { formatDay as formatLongDay } from '#/lib/calendar'
import { formatWholeEuros } from '#/lib/money'
import { FlowBar, SectionTitle } from '#/components/shared'

const W = 300
const H = 120

/** "solde connu au …, prévision à partir du …" (#215). */
export function knownBalanceNote(forecast: ForecastDto): string {
  const known = forecast.knownUntil ?? forecast.startingBalanceDate
  const from = `prévision à partir du ${formatShortDay(forecast.projectedFrom)}`
  return known ? `solde connu au ${formatShortDay(known)}, ${from}` : from
}

/**
 * The top of « Prévision » (owner's « A · Barre parlante », 2026-12-18):
 * the month-end balance as the page's one figure, today's balance under
 * it, the « Le mois » bar of what still comes in against what goes out,
 * then the day-by-day curve alone in a card. Touched, dragged, hovered or
 * moved with ← → the curve marks a day and the big figure shows it. No
 * low point and no note (owner, 13:19): a dot under the curve marks each
 * day money comes in (green) or goes out (orange).
 */
export function ForecastCurve({ forecast }: { forecast: ForecastDto }) {
  const [active, setActive] = useState<number | null>(null)
  const { points } = forecast
  if (points.length === 0) return null
  const last = points.length - 1
  const shown = active ?? last
  const point = points[shown]
  const outCents = Math.abs(
    forecast.expectedDebitsCents + (forecast.estimate?.totalCents ?? 0),
  )
  return (
    <section aria-label="Chiffres clés" className="space-y-3">
      <div className="space-y-2">
        <AnswerFigure
          label={shown === last ? 'Fin de mois' : formatShortDay(point.date)}
          value={formatWholeEuros(point.balanceCents)}
          tone={point.balanceCents < 0 ? 'bad' : 'neutral'}
        />
        <p className="text-muted-foreground text-sm">
          Aujourd’hui{' '}
          <span className="text-foreground font-semibold tabular-nums">
            {formatWholeEuros(forecast.startingBalanceCents)}
          </span>
        </p>
      </div>
      {(forecast.expectedCreditsCents > 0 || outCents > 0) && (
        <dl>
          <FlowBar
            inCents={forecast.expectedCreditsCents}
            outCents={outCents}
            inLabel="À recevoir"
            outLabel="À payer"
          />
        </dl>
      )}
      <div className="space-y-1.5">
        <SectionTitle title="Jour par jour" />
        <div className="glass-card rounded-card px-4 pt-4 pb-9">
          <Curve forecast={forecast} active={active} onActive={setActive} />
        </div>
      </div>
      <DayTable forecast={forecast} />
    </section>
  )
}

function Curve({
  forecast,
  active,
  onActive,
}: {
  forecast: ForecastDto
  active: number | null
  onActive: (index: number | null) => void
}) {
  const values = forecast.points.map((p) => p.balanceCents)
  const last = values.length - 1
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  const x = (i: number) => (last === 0 ? W / 2 : (i / last) * W)
  const y = (v: number) => H - 6 - ((v - low) / span) * (H - 12)
  const line = values
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')
  const at = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = (event.clientX - box.left) / (box.width || 1)
    return Math.min(last, Math.max(0, Math.round(share * last)))
  }
  const shown = active ?? last
  const dot = (i: number, className: string) => (
    // In HTML, so the dot stays round on a stretched curve.
    <span
      aria-hidden
      className={cn(
        'border-card absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2',
        className,
      )}
      style={{
        left: `${(x(i) / W) * 100}%`,
        top: `${(y(values[i]) / H) * 100}%`,
      }}
    />
  )
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Solde prévu par jour"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown}
      aria-valuetext={`${formatLongDay(forecast.points[shown].date)}, ${formatWholeEuros(values[shown])}`}
      aria-description={knownBalanceNote(forecast)}
      data-testid="forecast-curve"
      className="focus-visible:ring-ring relative h-32 cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-4"
      onPointerDown={(event) => onActive(at(event))}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse' || event.buttons) onActive(at(event))
      }}
      onPointerUp={(event) => {
        if (event.pointerType !== 'mouse') onActive(null)
      }}
      onPointerCancel={() => onActive(null)}
      onPointerLeave={() => onActive(null)}
      onBlur={() => onActive(null)}
      onKeyDown={(event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
        if (event.key === 'Escape') onActive(null)
        if (!step) return
        event.preventDefault()
        onActive(Math.min(last, Math.max(0, shown + step)))
      }}
    >
      <svg
        aria-hidden
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-32 w-full overflow-visible"
      >
        <path
          d={`${line} L${x(last)},${H} L0,${H} Z`}
          className="fill-chart-savings/12"
          stroke="none"
        />
        <path
          d={line}
          fill="none"
          strokeWidth="2.5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-chart-savings"
        />
      </svg>
      <DayDots forecast={forecast} x={x} />
      {active !== null && (
        <span
          aria-hidden
          data-testid="forecast-marker"
          className="border-muted-foreground/60 pointer-events-none absolute inset-y-0 border-l border-dashed"
          style={{ left: `${(x(active) / W) * 100}%` }}
        />
      )}
      {active !== null && dot(active, 'bg-chart-savings')}
    </div>
  )
}

/** A dot under the curve on each day with money in (green) or out (orange). */
function DayDots({
  forecast,
  x,
}: {
  forecast: ForecastDto
  x: (index: number) => number
}) {
  const index = new Map(forecast.points.map((p, i) => [p.date, i]))
  const days = new Map<string, { in: boolean; out: boolean }>()
  for (const item of forecast.items) {
    const day = days.get(item.date) ?? { in: false, out: false }
    if (item.amountCents > 0) day.in = true
    else day.out = true
    days.set(item.date, day)
  }
  return [...days].flatMap(([date, day]) => {
    const i = index.get(date)
    if (i === undefined) return []
    const kinds = [day.in && 'bg-chart-income', day.out && 'bg-chart-expense']
    return kinds
      .filter(Boolean)
      .map((tone, k) => (
        <span
          key={`${date}-${tone}`}
          aria-hidden
          data-testid="forecast-day-dot"
          className={cn(
            'absolute size-2 -translate-x-1/2 rounded-full',
            tone as string,
          )}
          style={{ left: `${(x(i) / W) * 100}%`, bottom: -14 - k * 10 }}
        />
      ))
  })
}

/** The days for screen readers: date and balance. */
function DayTable({ forecast }: { forecast: ForecastDto }) {
  return (
    <div className="sr-only">
      <table
        aria-label={`Solde prévu par jour, du ${formatLongDay(forecast.today)} au ${formatLongDay(forecast.monthEnd)}`}
      >
        <thead>
          <tr>
            <th>Jour</th>
            <th>Solde prévu</th>
          </tr>
        </thead>
        <tbody>
          {forecast.points.map((point) => (
            <tr key={point.date}>
              <td>{formatLongDay(point.date)}</td>
              <td>{formatWholeEuros(point.balanceCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
