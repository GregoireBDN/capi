import { cn } from '@capi/ui'
import { CarIcon, PercentIcon } from 'lucide-react'
import type { FuelShareMode } from '#/api/types.gen'

/**
 * The fuel share's mode as two tiles (#963, 2026-12-13: « Moitié » folded
 * into the % tile, half is 50 %; the owner then asked for simple icons): a
 * plain icon, a short label, the chosen one ringed. A tap picks.
 */
export function ModeTiles({
  mode,
  bps,
  onPick,
}: {
  mode: FuelShareMode
  bps: number
  onPick: (mode: FuelShareMode) => void
}) {
  const tiles = [
    {
      value: 'percent',
      label: 'Partagé',
      picture: <PercentIcon aria-hidden className="size-[1.4rem]" />,
    },
    {
      value: 'own_car',
      label: 'Chacun sa voiture',
      picture: <CarIcon aria-hidden className="size-[1.4rem]" />,
    },
  ] as const
  return (
    <div role="radiogroup" aria-label="Partage" className="flex gap-1.5">
      {tiles.map(({ value, label, picture }) => {
        const on = value === (mode === 'half' ? 'percent' : mode)
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={value === 'own_car' ? label : `Partagé, ${100 - bps / 100} %`}
            onClick={() => onPick(value)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2.5 text-xs transition-colors',
              on
                ? 'bg-card text-foreground ring-primary font-medium shadow-sm ring-2'
                : 'bg-muted text-muted-foreground',
            )}
          >
            <span className={on ? 'text-primary' : undefined}>{picture}</span>
            <span className="w-full text-center leading-tight text-balance">
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
