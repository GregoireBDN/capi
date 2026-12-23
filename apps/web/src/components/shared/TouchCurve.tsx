import type { PointerEvent } from 'react'
import { formatWholeEuros } from '@capi/shared/money'

/** One point of the curve: its value and the words for its day. */
export interface CurvePoint {
  cents: number
  /** « Fin oct. 2026 », « Aujourd’hui ». */
  label: string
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
}: {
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
      aria-valuetext={`${points[shown].label}, ${formatWholeEuros(points[shown].cents)}`}
      data-testid={`${testId}-curve`}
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
          data-testid={`${testId}-marker`}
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
