import { cn } from '@capi/ui'
import { CarIcon, CheckIcon, PercentIcon, RouteIcon } from 'lucide-react'
import type { FuelShareMode } from '#/api/types.gen'

/**
 * The fuel share's mode as tiles (#963, 2026-12-13: « Moitié » folded
 * into the % tile, half is 50 %; then simple icons; then no ring: depth and
 * a check). The other tile sits hollow (`track-surface`), the chosen one rises
 * (`card-surface`) on a pale primary tint, its icon on a primary disc and a
 * check on that disc; one colour for all (the owner, no colour per choice).
 * « Au km » (#964) is the third. A tap picks.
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
      Icon: PercentIcon,
    },
    {
      value: 'own_car',
      label: 'Voiture',
      Icon: CarIcon,
    },
    {
      value: 'per_km',
      label: 'Au km',
      Icon: RouteIcon,
    },
  ] as const
  return (
    <div role="radiogroup" aria-label="Partage" className="flex gap-1.5">
      {tiles.map(({ value, label, Icon }) => {
        const on = value === (mode === 'half' ? 'percent' : mode)
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={
              value === 'own_car'
                ? 'Chacun sa voiture'
                : value === 'per_km'
                  ? 'Au km, selon les trajets'
                  : `Partagé, ${100 - bps / 100} %`
            }
            onClick={() => onPick(value)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-3 text-xs transition-shadow',
              on
                ? 'card-surface bg-primary/12 text-foreground font-medium'
                : 'track-surface text-muted-foreground',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'relative flex size-[1.9rem] items-center justify-center rounded-full',
                on
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted-foreground/12 text-muted-foreground',
              )}
            >
              <Icon className="size-[1.1rem]" />
              {on && (
                <span className="bg-primary text-primary-foreground ring-card absolute -right-1 -bottom-1 flex size-[0.85rem] items-center justify-center rounded-full ring-2">
                  <CheckIcon strokeWidth={3} className="size-[0.55rem]" />
                </span>
              )}
            </span>
            <span className="w-full text-center leading-tight text-balance">
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
