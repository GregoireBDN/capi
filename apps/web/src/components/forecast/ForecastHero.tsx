import type { ReactNode } from 'react'
import type { ForecastDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'

const W = 300
const H = 70

/**
 * The top of « Prévision » (owner's « C · Carte bleue fin de mois »,
 * 2026-12-18): one blue card, the month-end balance in large (or the day
 * touched on the curve below), today's balance under it, and the month's
 * curve drawn in white across the card's foot.
 */
export function ForecastHero({
  forecast,
  label,
  cents,
  action,
}: {
  forecast: ForecastDto
  /** « Fin de mois », or the day shown. */
  label: string
  cents: number
  /** At the top right (the settings' gear). */
  action?: ReactNode
}) {
  const values = forecast.points.map((p) => p.balanceCents)
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  const last = Math.max(values.length - 1, 1)
  const line = values
    .map(
      (v, i) =>
        `${i ? 'L' : 'M'}${((i / last) * W).toFixed(1)},${(H - 4 - ((v - low) / span) * (H - 8)).toFixed(1)}`,
    )
    .join(' ')
  return (
    <div
      data-slot="forecast-hero"
      className="rounded-card relative overflow-hidden bg-[linear-gradient(150deg,var(--primary),color-mix(in_oklab,var(--primary)_60%,black))] p-5 text-white shadow-[0_18px_30px_-18px_var(--primary)]"
    >
      <p className="text-sm text-white/75">{label}</p>
      {action && <div className="absolute top-3 right-3">{action}</div>}
      <p className="font-figure text-[min(3.4rem,15cqi)] leading-tight tabular-nums italic">
        {formatWholeEuros(cents)}
      </p>
      <p className="mt-1 text-sm text-white/75">
        Aujourd’hui{' '}
        <span className="font-semibold text-white tabular-nums">
          {formatWholeEuros(forecast.startingBalanceCents)}
        </span>
      </p>
      <svg
        aria-hidden
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="mt-3 block h-16 w-full overflow-visible"
      >
        <path
          d={`${line} L${W},${H} L0,${H} Z`}
          fill="white"
          fillOpacity="0.15"
        />
        <path
          d={line}
          fill="none"
          stroke="white"
          strokeWidth="2.5"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  )
}
