import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { CheckIcon, PencilIcon, PlusIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { ReserveDto } from '#/api/types.gen'
import { categoryIconComponent } from '#/components/categories'
import { HATCHED, envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { fillRatio, fullText } from './format'

/**
 * The tubes (#996 « B · Tubes », #1075 « B · Tout dans les tubes »): one
 * row per reserve in the plan's order, the tube filled flat in its colour
 * as far as it holds, its name and « held / target » inside (hatched
 * without a target); a tap opens the envelope. Under each, its part of the
 * month as an edit pill, « +130 € / mois · juil. »: a tap sets it. Then a
 * « Nouvelle réserve » tube.
 */
export function Tubes({
  reserves,
  currentMonth,
  onShare,
  onCreate,
}: {
  reserves: readonly ReserveDto[]
  currentMonth: string
  onShare: (reserve: ReserveDto) => void
  onCreate: () => void
}) {
  return (
    <div className="space-y-3">
      <ol className="space-y-3" aria-label="Réserves">
        {reserves.map((reserve) => (
          <li key={reserve.envelopeId} className="space-y-1">
            <Tube reserve={reserve} />
            <SharePill
              reserve={reserve}
              currentMonth={currentMonth}
              onClick={() => onShare(reserve)}
            />
          </li>
        ))}
      </ol>
      <button
        type="button"
        onClick={onCreate}
        className="bg-primary/10 text-primary focus-visible:ring-ring flex h-[2.2rem] w-full items-center justify-center gap-1.5 rounded-2xl px-2.5 text-sm font-semibold outline-none focus-visible:ring-2 [&_svg]:size-4"
      >
        <PlusIcon aria-hidden />
        Nouvelle réserve
      </button>
    </div>
  )
}

function Tube({ reserve }: { reserve: ReserveDto }) {
  const color = envelopeColor(reserve)
  const Icon = categoryIconComponent(reserve.icon ?? 'piggy-bank')
  const ratio = fillRatio(reserve)
  const noTarget = reserve.targetCents === null
  const held = formatWholeEuros(reserve.totalCents)
  const label = noTarget
    ? `${reserve.name}, ${held}`
    : `${reserve.name}, ${held} sur ${formatWholeEuros(reserve.targetCents!)}`
  return (
    <Link
      to={ROUTES.envelope}
      params={{ envelopeId: reserve.envelopeId }}
      aria-label={label}
      className="glass-card focus-visible:ring-ring relative flex min-h-[2.2rem] min-w-0 items-center gap-2 overflow-hidden rounded-2xl px-2.5 py-1.5 outline-none focus-visible:ring-2"
      style={noTarget ? { backgroundImage: HATCHED } : undefined}
    >
      <span
        aria-hidden="true"
        className="flat-fill absolute inset-y-0 left-0 transition-[width]"
        style={{ '--fill': color, width: `${ratio * 100}%` } as CSSProperties}
      />
      <Icon
        aria-hidden
        className="relative size-4 shrink-0"
        style={{ color }}
      />
      <span aria-hidden="true" className="relative min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {reserve.name}
        </span>
        <span className="block text-xs whitespace-nowrap tabular-nums">
          <span className="font-bold">{held}</span>
          {!noTarget && (
            <span className="text-muted-foreground">
              {' '}
              / {formatWholeEuros(reserve.targetCents!)}
            </span>
          )}
        </span>
      </span>
    </Link>
  )
}

/**
 * What the reserve gets each month and when it is full, as a button that
 * sets its part: tinted in its colour, a pencil at the end. Full: a check.
 */
function SharePill({
  reserve,
  currentMonth,
  onClick,
}: {
  reserve: ReserveDto
  currentMonth: string
  onClick: () => void
}) {
  const color = envelopeColor(reserve)
  const full = reserve.monthsToFull === 0
  const when = reserve.fullMonth ? fullText(reserve, currentMonth) : null
  if (full) {
    return (
      <p
        className="text-muted-foreground flex items-center gap-1 px-2.5 text-sm"
        style={{ color }}
      >
        <CheckIcon aria-hidden className="size-4" />
        <span className="font-semibold">Plein</span>
      </p>
    )
  }
  const amount = `+${formatWholeEuros(reserve.plannedCents)} / mois`
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${reserve.name} : ${amount}${when ? `, plein en ${when}` : ''}. Changer`}
      className="focus-visible:ring-ring touch-hitbox relative inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-sm whitespace-nowrap tabular-nums outline-none focus-visible:ring-2"
      style={{ background: `color-mix(in srgb, ${color} 12%, transparent)` }}
    >
      <span className="font-bold" style={{ color }}>
        {amount}
      </span>
      {when && (
        <span
          className={cn(
            reserve.late
              ? 'text-chart-over font-semibold'
              : 'text-muted-foreground',
          )}
        >
          · {when}
        </span>
      )}
      <PencilIcon aria-hidden className="size-3.5" style={{ color }} />
    </button>
  )
}
