import { cn } from '@capi/ui'
import type { PointerEvent } from 'react'
import { formatShortMonth } from '#/lib/calendar'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'

/*
 * The dashboard's « Patrimoine » curve (#1177, « B · Le grand chiffre
 * change »), shared with Crypto (#1095): no head of its own, the page's
 * big figure follows the finger and `WorthAside` sits beside it.
 */

/** A point of a value curve: a month end, or today (`month` null). */
export interface WorthPoint {
  cents: number
  month: string | null
}

const CURVE_W = 300
const CURVE_H = 80

/** « Fin oct. 2026 » for a month end, « Aujourd’hui » for today. */
export function pointLabel(point: WorthPoint): string {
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
export function WorthCurve({
  points,
  active,
  onActive,
  label = 'Patrimoine en fin de mois',
}: {
  points: WorthPoint[]
  /** The slider's accessible name. */
  label?: string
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
      aria-label={label}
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
export function WorthAside({
  gain,
  label,
}: {
  gain: number | null
  label: string
}) {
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
