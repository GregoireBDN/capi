import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { ReserveDto } from '#/api/types.gen'
import { categoryIconComponent } from '#/components/categories/category-icons'
import { HATCHED } from '#/components/envelopes/EnvelopeAvatar'
import { envelopeColor } from '#/components/envelopes/format'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { fillRatio, fullText } from './format'

/**
 * The tubes (#996, the owner's « B · Tubes », after jars broke past three
 * envelopes): one row per reserve in the plan's order, its rank on a disc
 * in its colour along a dashed line (the money flowing down), the tube
 * filled flat in its colour as far as it holds, with an edge where it
 * stops; the name inside, the month it will be full on the right. Hatched
 * without a target. A tap opens the envelope. Any number of reserves.
 */
export function Tubes({
  reserves,
  currentMonth,
}: {
  reserves: readonly ReserveDto[]
  currentMonth: string
}) {
  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="border-muted-foreground/40 absolute -top-3 bottom-6 left-[0.68rem] border-l-2 border-dashed"
      />
      <ol className="relative space-y-2" aria-label="Réserves">
        {reserves.map((reserve) => (
          <li key={reserve.envelopeId}>
            <Tube reserve={reserve} currentMonth={currentMonth} />
          </li>
        ))}
      </ol>
    </div>
  )
}

function Tube({
  reserve,
  currentMonth,
}: {
  reserve: ReserveDto
  currentMonth: string
}) {
  const color = envelopeColor(reserve)
  const Icon = categoryIconComponent(reserve.icon ?? 'piggy-bank')
  const ratio = fillRatio(reserve)
  const noTarget = reserve.targetCents === null
  const full = reserve.monthsToFull === 0
  const when = fullText(reserve, currentMonth)
  const label = [
    `${reserve.rank}. ${reserve.name}`,
    noTarget
      ? formatWholeEuros(reserve.totalCents)
      : `${formatWholeEuros(reserve.totalCents)} sur ${formatWholeEuros(reserve.targetCents!)}`,
    full ? 'plein' : reserve.fullMonth ? `plein en ${when}` : null,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <Link
      to={ROUTES.envelope}
      params={{ envelopeId: reserve.envelopeId }}
      aria-label={label}
      className="focus-visible:ring-ring flex items-center gap-2 rounded-2xl outline-none focus-visible:ring-2"
    >
      <span
        aria-hidden="true"
        className="grid size-[1.4rem] shrink-0 place-items-center rounded-full text-[0.68rem] font-bold text-white tabular-nums"
        style={{ backgroundColor: color }}
      >
        {full ? <CheckIcon className="size-3.5" /> : reserve.rank}
      </span>
      <span
        className="glass-card relative flex h-[2.2rem] min-w-0 flex-1 items-center gap-1.5 overflow-hidden rounded-2xl px-2.5"
        style={noTarget ? { backgroundImage: HATCHED } : undefined}
      >
        <span
          aria-hidden="true"
          className="flat-fill absolute inset-y-0 left-0 transition-[width]"
          style={
            {
              '--fill': color,
              width: `${ratio * 100}%`,
              boxShadow:
                ratio > 0 && ratio < 1 ? `inset -3px 0 ${color}` : undefined,
            } as CSSProperties
          }
        />
        <Icon
          aria-hidden
          className="relative size-4 shrink-0"
          style={{ color }}
        />
        <span
          aria-hidden="true"
          className="relative min-w-0 flex-1 truncate text-sm font-semibold"
        >
          {reserve.name}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            'relative shrink-0 text-xs whitespace-nowrap tabular-nums',
            reserve.late
              ? 'text-chart-over font-medium'
              : 'text-muted-foreground',
          )}
        >
          {when}
        </span>
      </span>
    </Link>
  )
}
