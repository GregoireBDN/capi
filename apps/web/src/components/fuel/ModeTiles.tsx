import { cn } from '@capi/ui'
import { CarFrontIcon, ContrastIcon, PercentIcon } from 'lucide-react'
import type { FuelShareDto, FuelShareMode } from '#/api/types.gen'
import { colorOfContact, contactPartOf } from '#/components/owed'

/**
 * The fuel share's mode as three tiles (#963, the owner's « A · Trois
 * tuiles », 2026-12-13): each draws the split it would give of the last
 * pot, a tap picks it.
 */
export function ModeTiles({
  mode,
  bps,
  pot,
  contactName,
  onPick,
}: {
  mode: FuelShareMode
  bps: number
  pot: FuelShareDto['lastPot']
  contactName: string
  onPick: (mode: FuelShareMode) => void
}) {
  const tiles = [
    { value: 'half', label: 'Moitié', icon: ContrastIcon },
    { value: 'percent', label: `${bps / 100} %`, icon: PercentIcon },
    { value: 'own_car', label: 'Voiture', icon: CarFrontIcon },
  ] as const
  return (
    <div role="radiogroup" aria-label="Partage" className="flex gap-2">
      {tiles.map(({ value, label, icon: Icon }) => {
        const on = value === mode
        const theirs = pot ? contactPartOf(pot, value, bps) : 0
        const mine = pot ? pot.potCents - theirs : 0
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onPick(value)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl px-1.5 py-2 text-xs transition-colors',
              on
                ? 'bg-card text-foreground ring-primary font-medium ring-2'
                : 'bg-muted text-muted-foreground',
            )}
          >
            <Icon aria-hidden className="size-[0.7rem]" />
            <span
              aria-hidden
              className="flex h-1.5 w-full overflow-hidden rounded-full"
            >
              {pot && pot.potCents > 0 ? (
                <>
                  <span
                    className="bg-primary"
                    style={{ flexGrow: Math.max(0, mine) }}
                  />
                  <span
                    className={colorOfContact(contactName)}
                    style={{ flexGrow: Math.max(0, theirs) }}
                  />
                </>
              ) : (
                <span className="bg-muted-foreground/30 flex-1" />
              )}
            </span>
            <span className="truncate break-normal whitespace-nowrap">
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
