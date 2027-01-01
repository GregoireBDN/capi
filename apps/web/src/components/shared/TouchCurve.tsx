import { AreaChart, cn, formatMonthShort } from '@capi/ui'
import { useEffect, useId, useState } from 'react'
import { formatWholeEuros } from '@capi/shared/money'
import { touchIndex } from './touch-index'

/** One point of the curve: its value and the words for its day. */
export interface CurvePoint {
  cents: number
  /** « Fin oct. 2026 », « Aujourd’hui ». */
  label: string
  /** Its month (`2026-10`), written under the scale on a computer. */
  month?: string | null
}

/** From here up the curve is a chart with its scale (`md`). */
const DESK_QUERY = '(min-width: 768px)'
const DESK_HEIGHT = 240
/** More points than this and the months carry their year. */
const YEAR_OF_POINTS = 13

/** Whether the window is a computer's; unknown until mounted. */
function useDesk(): boolean | undefined {
  const [desk, setDesk] = useState<boolean>()
  useEffect(() => {
    const query = window.matchMedia(DESK_QUERY)
    const update = () => setDesk(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return desk
}

/** `2026-10` → « oct. », « oct. 26 » on a curve longer than a year. */
function monthTick(month: string, long: boolean): string {
  const short = formatMonthShort(month)
  return long ? `${short} ${month.slice(2, 4)}` : short
}

/**
 * The curve on a computer (the owner's « B · Axe à droite », 2026-12-27, #1507):
 * a tall chart with its scale on the right, today's value on it, the months
 * under it and a bubble where the pointer is.
 */
function DeskCurve({
  label,
  points,
  onActive,
}: {
  label: string
  points: CurvePoint[]
  onActive: (index: number | null) => void
}) {
  const long = points.length > YEAR_OF_POINTS
  return (
    <AreaChart
      data={points.map((point, i) => ({ i: String(i), value: point.cents }))}
      index="i"
      config={{ value: { label, color: 'var(--primary)' } }}
      height={DESK_HEIGHT}
      label={label}
      zeroBaseline={false}
      touchOnPhone={false}
      valueFormatter={formatWholeEuros}
      indexFormatter={(i) => {
        const month = points[Number(i)]?.month
        return month ? monthTick(month, long) : ''
      }}
      tooltipIndexFormatter={(i) => points[Number(i)]?.label ?? ''}
      onActiveIndex={(i) => onActive(i === null ? null : Number(i))}
    />
  )
}

const CURVE_W = 300
const CURVE_H = 80

/**
 * The dashboard's curve (#1177), shared with the account pages (#1093):
 * the month ends as a line over a soft area. Touched, dragged, hovered or
 * moved with the arrow keys, it marks the nearest month end and hands it to
 * `onActive`; let go, `null` (owner, 2026-12-17, #1177 « B · Le grand
 * chiffre change »). Vertical swipes still scroll the page.
 */
export function TouchCurve({
  label,
  testId,
  points,
  active,
  onActive,
  scale = true,
  endDot = false,
  color = 'var(--primary)',
}: {
  /** The bare curve's (#1724: an answer's own). */
  color?: string
  /**
   * On a computer, a tall chart with its scale (default); `false` keeps
   * the bare curve on every width (across the foot of a coloured card).
   */
  scale?: boolean
  /** A dot where the bare curve ends, while nothing is touched (#1902). */
  endDot?: boolean
  /** What the curve is, for screen readers. */
  label: string
  /** `<testId>-curve` and `<testId>-marker`. */
  testId: string
  points: CurvePoint[]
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
  const shown = active ?? last
  const desk = useDesk()
  const wash = useId().replace(/:/g, '')
  if (scale && desk) {
    return <DeskCurve label={label} points={points} onActive={onActive} />
  }
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown}
      aria-valuetext={`${points[shown].label}, ${formatWholeEuros(points[shown].cents)}`}
      data-testid={`${testId}-curve`}
      className={cn(
        'focus-visible:ring-ring relative h-20 cursor-crosshair touch-pan-y rounded-md outline-none select-none focus-visible:ring-2 focus-visible:ring-offset-4',
        // Until the window is known, a computer keeps the chart's room.
        scale && desk === undefined && 'md:invisible md:h-[240px]',
      )}
      {...touchIndex({
        last,
        shown,
        at: (share) => Math.round(share * last),
        onActive,
      })}
    >
      <svg
        aria-hidden
        viewBox={`0 0 ${CURVE_W} ${CURVE_H}`}
        preserveAspectRatio="none"
        className="block h-20 w-full overflow-visible"
        style={{ color }}
      >
        {endDot && (
          // Cut short, the wash fades out instead of ending on an edge.
          <linearGradient id={wash} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="currentColor" stopOpacity={0.22} />
            <stop offset="1" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        )}
        <path
          d={`${line} L${CURVE_W},${CURVE_H} L0,${CURVE_H} Z`}
          fill={endDot ? `url(#${wash})` : 'currentColor'}
          fillOpacity={endDot ? 1 : 0.1}
          stroke="none"
        />
        <path
          d={line}
          fill="none"
          strokeWidth="2"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          stroke="currentColor"
        />
      </svg>
      {active !== null && (
        // In HTML, so the dot stays round on a stretched curve.
        <span
          aria-hidden
          data-testid={`${testId}-marker`}
          className="pointer-events-none absolute inset-y-0 border-l border-dashed border-muted-foreground/60"
          style={{ left: `${(x(active) / CURVE_W) * 100}%` }}
        >
          <span
            className="border-card absolute -left-[6.5px] size-3 -translate-y-1/2 rounded-full border-2"
            style={{
              top: `${(y(values[active]) / CURVE_H) * 100}%`,
              backgroundColor: color,
            }}
          />
        </span>
      )}
      {endDot && active === null && (
        <span
          aria-hidden
          data-testid={`${testId}-end`}
          className="border-card pointer-events-none absolute right-0 size-4 translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]"
          style={{
            top: `${(y(values[last]) / CURVE_H) * 100}%`,
            backgroundColor: color,
          }}
        />
      )}
    </div>
  )
}
