import { cn } from '@capi/ui'
import type { FuelShareMode } from '#/api/types.gen'
import { colorOfContact } from '#/components/owed'

/** Fills of the two sides: the owner's primary, the contact's disc colour. */
interface Sides {
  me: string
  them: string
}

/** Moitié: a fuel drop cut in two. */
function HalfPicture({ me, them }: Sides) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-[2.1rem]">
      <clipPath id="fuel-drop">
        <path d="M24 4S10 20 10 30a14 14 0 0 0 28 0C38 20 24 4 24 4z" />
      </clipPath>
      <g clipPath="url(#fuel-drop)">
        <rect width="24" height="48" fill={me} />
        <rect x="24" width="24" height="48" fill={them} />
      </g>
    </svg>
  )
}

/** Pourcentage: a pie, the contact's slice at their share. */
function PercentPicture({ me, them, bps }: Sides & { bps: number }) {
  const angle = (bps / 10_000) * 2 * Math.PI
  const x = 24 - 18 * Math.sin(angle)
  const y = 24 - 18 * Math.cos(angle)
  const large = bps > 5_000 ? 1 : 0
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-[2.1rem]">
      <circle cx="24" cy="24" r="18" fill={me} />
      {bps > 0 && bps < 10_000 && (
        <path
          d={`M24 24V6A18 18 0 ${large} 0 ${x.toFixed(2)} ${y.toFixed(2)}z`}
          fill={them}
        />
      )}
      {bps >= 10_000 && <circle cx="24" cy="24" r="18" fill={them} />}
    </svg>
  )
}

function Car({ fill, x, y }: { fill: string; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.15)`}>
      <path d="M2 20h18v-7l-3-6H5l-3 6z" fill={fill} />
      <circle cx="6" cy="20" r="2.5" className="fill-foreground" />
      <circle cx="16" cy="20" r="2.5" className="fill-foreground" />
    </g>
  )
}

/** Chacun sa voiture: two cars, one in each colour. */
function OwnCarPicture({ me, them }: Sides) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-[2.1rem]">
      <Car fill={me} x={0} y={2} />
      <Car fill={them} x={20} y={16} />
    </svg>
  )
}

/**
 * The fuel share's mode as three tiles (#963, the owner's « B · Pictos
 * dessinés », 2026-12-13): a two-colour picture each (the owner's colour
 * and the contact's), a short label, the chosen one ringed. A tap picks.
 */
export function ModeTiles({
  mode,
  bps,
  contactName,
  onPick,
}: {
  mode: FuelShareMode
  bps: number
  contactName: string
  onPick: (mode: FuelShareMode) => void
}) {
  const sides: Sides = {
    me: 'var(--primary)',
    them: `var(--${colorOfContact(contactName).replace('bg-', '')})`,
  }
  const tiles = [
    { value: 'half', label: 'Moitié', picture: <HalfPicture {...sides} /> },
    {
      value: 'percent',
      label: `${100 - bps / 100} %`,
      picture: <PercentPicture {...sides} bps={bps} />,
    },
    {
      value: 'own_car',
      label: 'Chacun',
      picture: <OwnCarPicture {...sides} />,
    },
  ] as const
  return (
    <div role="radiogroup" aria-label="Partage" className="flex gap-1.5">
      {tiles.map(({ value, label, picture }) => {
        const on = value === mode
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={value === 'own_car' ? 'Chacun sa voiture' : label}
            onClick={() => onPick(value)}
            className={cn(
              'flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2.5 text-xs transition-colors',
              on
                ? 'bg-card text-foreground ring-primary font-medium shadow-sm ring-2'
                : 'bg-muted text-muted-foreground',
            )}
          >
            {picture}
            <span className="w-full text-center tracking-tight whitespace-nowrap">
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
