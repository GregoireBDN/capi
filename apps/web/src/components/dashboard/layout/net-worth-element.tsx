import { AnswerFigure, Card, cn, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { PointerEvent } from 'react'
import type {
  DashboardHistoryDto,
  DashboardOverviewDto,
  DashboardWidgetDto,
} from '#/api/types.gen'
import { formatShortMonth } from '#/lib/calendar'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { dashboardHistoryQuery } from '../queries'
import {
  ElementCard,
  ElementTitle,
  NoAccountLeft,
  pickAccounts,
} from './element-card'

const WORTH_PERIODS = [1, 3, 10] as const
type WorthPeriod = (typeof WORTH_PERIODS)[number]
const WORTH_PERIOD_KEY = 'capi.dashboard.netWorthYears'

/** The period last picked on this device; storage may be refused. */
function storedPeriod(): WorthPeriod {
  try {
    const value = Number(localStorage.getItem(WORTH_PERIOD_KEY))
    return (WORTH_PERIODS as readonly number[]).includes(value)
      ? (value as WorthPeriod)
      : 1
  } catch {
    return 1
  }
}

/**
 * « 1 an · 3 ans · 10 ans » under the curve's card, on the left (owner,
 * 2026-12-17, #1177), the picked one on a solid blue pill with white text,
 * like the month bar's keys (owner, 2026-12-14, « C · Pastille bleue »;
 * underlined words read poorly).
 */
function PeriodSwitch({
  periods,
  value,
  onChange,
}: {
  periods: readonly WorthPeriod[]
  value: WorthPeriod
  onChange: (period: WorthPeriod) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Période"
      className="flex gap-1.5 text-sm font-semibold"
    >
      {periods.map((period) => (
        <button
          key={period}
          type="button"
          role="radio"
          aria-checked={value === period}
          onClick={() => onChange(period)}
          className={cn(
            'focus-visible:ring-ring relative rounded-full px-3.5 py-1.5 whitespace-nowrap outline-none focus-visible:ring-2 pointer-coarse:touch-hitbox',
            value === period
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {period === 1 ? '1 an' : `${period} ans`}
        </button>
      ))}
    </div>
  )
}

/** One point of the curve: a month end's value, or today's (`month` null). */
interface WorthPoint {
  cents: number
  month: string | null
}

const CURVE_W = 300
const CURVE_H = 80

/** « Fin oct. 2026 » for a month end, « Aujourd’hui » for today. */
function pointLabel(point: WorthPoint): string {
  return point.month === null
    ? 'Aujourd’hui'
    : `Fin ${formatShortMonth(point.month)}`
}

/**
 * The month ends as a line over a soft area. Touched, dragged, hovered or
 * moved with the arrow keys, it marks the nearest month end and hands it to
 * `onActive`; let go, `null` (owner, 2026-12-17, #1177 « B · Le grand
 * chiffre change »). Vertical swipes still scroll the page.
 */
function WorthCurve({
  points,
  active,
  onActive,
}: {
  points: WorthPoint[]
  active: number | null
  onActive: (index: number | null) => void
}) {
  const values = points.map((point) => point.cents)
  const last = values.length - 1
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  const x = (i: number) => (i / last) * CURVE_W
  const y = (v: number) => CURVE_H - 4 - ((v - low) / span) * (CURVE_H - 8)
  const line = values
    .map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`)
    .join(' ')
  const at = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const share = (event.clientX - box.left) / (box.width || 1)
    return Math.min(last, Math.max(0, Math.round(share * last)))
  }
  const shown = active ?? last
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="Patrimoine en fin de mois"
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown}
      aria-valuetext={`${pointLabel(points[shown])}, ${formatWholeEuros(points[shown].cents)}`}
      data-testid="net-worth-curve"
      className="focus-visible:ring-ring relative h-20 cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-4"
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
        viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
        preserveAspectRatio="none"
        className="block h-20 w-full overflow-visible"
      >
        <path
          d={`${line} L${CURVE_W},${CURVE_H} L0,${CURVE_H} Z`}
          className="fill-primary/10"
          stroke="none"
        />
        <path
          d={line}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          className="stroke-primary"
        />
      </svg>
      {active !== null && (
        // In HTML, so the dot stays round on a stretched curve.
        <span
          aria-hidden
          data-testid="net-worth-marker"
          className="pointer-events-none absolute inset-y-0 border-l border-dashed border-muted-foreground/60"
          style={{ left: `${(x(active) / CURVE_W) * 100}%` }}
        >
          <span
            className="bg-primary border-card absolute -left-[6.5px] size-3 -translate-y-1/2 rounded-full border-2"
            style={{ top: `${(y(values[active]) / CURVE_H) * 100}%` }}
          />
        </span>
      )}
    </div>
  )
}

/**
 * Beside the big figure, always: what the period gained up to the point
 * shown, and that point's date, « Aujourd’hui » until a month end is
 * touched (owner, 2026-12-17).
 */
function WorthAside({ gain, label }: { gain: number | null; label: string }) {
  return (
    <span className="block text-right whitespace-nowrap tabular-nums">
      {gain !== null && (
        <span
          data-testid="net-worth-gain"
          className={cn(
            'block text-sm font-semibold',
            gain >= 0 ? 'text-chart-delta-good' : 'text-chart-delta-bad',
          )}
        >
          {formatSignedWholeEuros(gain)}
        </span>
      )}
      <span
        data-testid="net-worth-date"
        className="text-muted-foreground block text-xs font-medium"
      >
        {label}
      </span>
    </span>
  )
}

/** « 1 compte », « 9 comptes ». */
function countLabel(count: number): string {
  return count === 1 ? '1 compte' : `${count} comptes`
}

/**
 * Each past month end's value (of the chosen accounts when `ids` is set),
 * the months before any balance left out; today's figure closes the curve.
 */
function monthEnds(
  months: DashboardHistoryDto['months'],
  ids: Set<string> | null,
): WorthPoint[] {
  return months.slice(0, -1).flatMap((month) => {
    const mine =
      ids === null
        ? null
        : month.accounts.filter((account) => ids.has(account.accountId))
    const cents =
      mine === null
        ? month.netWorthCents
        : mine.length > 0
          ? mine.reduce((sum, account) => sum + account.balanceCents, 0)
          : null
    return cents === null ? [] : [{ cents, month: month.month }]
  })
}

/**
 * « Patrimoine » (#495, the owner's « A »): today's net worth as the card's
 * big figure (#1089) and what it gained over the period under it, the
 * month ends as a curve, and « 1 an · 3 ans · 10 ans » under it, picked on
 * the card (remembered on the device), never a setting. A period the data does not reach is not
 * offered. On chosen accounts « n comptes » goes under the title, never passed off
 * as the whole, and every figure is those accounts' own.
 */
export function NetWorthElement({
  overview,
  widget,
  onEdit,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  onEdit?: () => void
}) {
  const [picked, setPicked] = useState<WorthPeriod>(storedPeriod)
  const [active, setActive] = useState<number | null>(null)
  // Ten years of month ends at once: switching is instant.
  const history = useQuery(dashboardHistoryQuery(10 * 12 + 1))
  const chosen = widget.accountIds
  const accounts =
    chosen === null ? null : pickAccounts(overview.accounts, chosen)
  // On chosen accounts, « n comptes » under the title, smaller and muted
  // (owner, 2026-12-14), never passed off as the whole.
  const subtitle = accounts === null ? undefined : countLabel(accounts.length)
  if (accounts?.length === 0) {
    return (
      <ElementCard title="Patrimoine" to={ROUTES.accounts}>
        <NoAccountLeft onEdit={onEdit} />
      </ElementCard>
    )
  }
  const ids = accounts === null ? null : new Set(accounts.map((a) => a.id))
  const total =
    accounts === null
      ? overview.netWorth.totalCents
      : accounts.reduce((sum, account) => sum + (account.balanceCents ?? 0), 0)
  const ends = monthEnds(history.data?.months ?? [], ids)
  // A longer period only once the data goes past the shorter one.
  const periods = WORTH_PERIODS.filter(
    (_, i) => i === 0 || ends.length > WORTH_PERIODS[i - 1] * 12 + 1,
  )
  const period = periods.includes(picked) ? picked : periods.at(-1)!
  const points: WorthPoint[] = [
    ...ends.slice(-period * 12),
    { cents: total, month: null },
  ]
  const shown = points[active ?? points.length - 1] ?? points.at(-1)!
  const gain = points.length > 1 ? shown.cents - points[0].cents : null
  function pick(next: WorthPeriod) {
    setPicked(next)
    setActive(null)
    try {
      localStorage.setItem(WORTH_PERIOD_KEY, String(next))
    } catch {
      // Not remembered: the card still switches.
    }
  }
  return (
    // No card (owner, 2026-12-14, « A · Sur la page »): the figure and its
    // gain side by side on the page, as on « Le mois » and « Placements »,
    // then only the curve and its periods in a card.
    <section className="min-w-0 space-y-1.5">
      <ElementTitle
        title="Patrimoine"
        subtitle={subtitle}
        to={ROUTES.accounts}
      />
      <div className="px-1 pb-1.5">
        <AnswerFigure
          size="page"
          data-testid="net-worth"
          value={formatWholeEuros(shown.cents)}
          aside={<WorthAside gain={gain} label={pointLabel(shown)} />}
        />
      </div>
      {/* Only the curve in a card (owner, 2026-12-14), its periods under it
          on the page (owner, 2026-12-17, #1177 « A · Sous la carte »). */}
      {history.isPending ? (
        <Skeleton className="h-20 w-full rounded-2xl" />
      ) : (
        points.length > 2 && (
          <>
            <Card className="min-w-0 px-3 pt-4 pb-3">
              <WorthCurve
                points={points}
                active={active}
                onActive={setActive}
              />
            </Card>
            {periods.length > 1 && (
              <div className="px-1 pt-1.5">
                <PeriodSwitch
                  periods={periods}
                  value={period}
                  onChange={pick}
                />
              </div>
            )}
          </>
        )
      )}
    </section>
  )
}

/* ---------------------------------------------------------------------------
 * Argent dû
 * ------------------------------------------------------------------------- */
