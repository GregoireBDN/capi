import { cn } from '@capi/ui'
import { CarIcon, CheckIcon, PercentIcon } from 'lucide-react'
import type { FuelShareMode } from '#/api/types.gen'

/**
 * The fuel share's mode as two tiles (#963, 2026-12-13: « Moitié » folded
 * into the % tile, half is 50 %; then simple icons; then no ring: depth and
 * a check). The other tile sits hollow (`glass-bar`), the chosen one rises
 * (`glass-card`) with its icon on a disc of its own colour and a check in a
 * corner. A tap picks.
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
      colour: 'var(--chart-7)',
      Icon: PercentIcon,
    },
    {
      value: 'own_car',
      label: 'Voiture',
      colour: 'var(--chart-3)',
      Icon: CarIcon,
    },
  ] as const
  return (
    <div role="radiogroup" aria-label="Partage" className="flex gap-1.5">
      {tiles.map(({ value, label, colour, Icon }) => {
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
                : `Partagé, ${100 - bps / 100} %`
            }
            onClick={() => onPick(value)}
            className={cn(
              'relative flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-3 text-xs transition-shadow',
              on
                ? 'glass-card text-foreground font-medium'
                : 'glass-bar text-muted-foreground',
            )}
          >
            {on && (
              <span
                aria-hidden
                className="text-primary-foreground absolute top-1.5 right-1.5 flex size-[0.9rem] items-center justify-center rounded-full"
                style={{ backgroundColor: colour }}
              >
                <CheckIcon strokeWidth={3} className="size-[0.6rem]" />
              </span>
            )}
            <span
              aria-hidden
              className="flex size-[1.9rem] items-center justify-center rounded-full"
              style={
                on
                  ? { backgroundColor: colour, color: 'white' }
                  : {
                      color: colour,
                      backgroundColor: `color-mix(in srgb, ${colour} 14%, transparent)`,
                    }
              }
            >
              <Icon className="size-[1.1rem]" />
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
