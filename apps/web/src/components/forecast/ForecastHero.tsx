import type { ReactNode } from 'react'
import type { ForecastDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'

/**
 * The top of « Prévision »: the month-end balance as the page's big figure
 * (or the day touched on the curve below), today's balance under it. On
 * the page, no card (the owner's « Chiffre sur la page », 2026-12-30: the
 * blue card and its gradient were « trop extravagante »).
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
  /** At the right (the settings' gear). */
  action?: ReactNode
}) {
  return (
    <div data-slot="forecast-hero" className="flex items-start gap-3 px-1">
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className="font-figure text-[min(56px,17cqi)] leading-[1.05] whitespace-nowrap">
          {formatWholeEuros(cents)}
        </p>
        <p className="text-muted-foreground mt-1 text-sm">
          Aujourd’hui{' '}
          <span className="text-foreground font-semibold tabular-nums">
            {formatWholeEuros(forecast.startingBalanceCents)}
          </span>
        </p>
      </div>
      {action}
    </div>
  )
}
