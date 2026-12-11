import { cn } from '@capi/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { CheckIcon } from 'lucide-react'
import type { ReserveDto } from '#/api/types.gen'
import { categoryIconComponent } from '#/components/categories/category-icons'
import { HATCHED } from '#/components/envelopes/EnvelopeAvatar'
import { envelopeColor } from '#/components/envelopes/format'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { fillRatio, fullText } from './format'

/** Below this share the rank sits above the fill, not on it. */
const LOW_FILL = 0.18

/** Narrowest jar: past four of them the row scrolls inside its card. */
const JAR_MIN_WIDTH_REM = 2.9
/** Widest jar, on a computer. */
const JAR_MAX_WIDTH_REM = 5.5

/**
 * The jars (#996, the owner's « B · Réserves »): one per reserve in the
 * plan's order, filled to its share in its colour, its rank at the bottom,
 * its name and the month it will be full below; hatched without a target.
 * A tap opens the envelope.
 */
export function Jars({
  reserves,
  currentMonth,
}: {
  reserves: readonly ReserveDto[]
  currentMonth: string
}) {
  const count = reserves.length
  return (
    <div className="-mx-1 overflow-x-auto px-1 pb-1">
      <div
        className="mx-auto flex flex-col"
        style={{
          minWidth: `${count * (JAR_MIN_WIDTH_REM + 0.45)}rem`,
          maxWidth: `${count * (JAR_MAX_WIDTH_REM + 0.45)}rem`,
        }}
      >
        <FlowLines count={count} />
        <ol className="flex items-start gap-2" aria-label="Réserves">
          {reserves.map((reserve) => (
            <li key={reserve.envelopeId} className="min-w-0 flex-1">
              <Jar reserve={reserve} currentMonth={currentMonth} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}

/** The monthly amount flowing down to each jar: dashed, muted. */
function FlowLines({ count }: { count: number }) {
  if (count === 0) return null
  const xs = Array.from({ length: count }, (_, i) => ((i + 0.5) / count) * 100)
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 10"
      preserveAspectRatio="none"
      className="text-muted-foreground/60 h-5 w-full"
    >
      <path
        d={[
          'M50 0V4',
          `M${xs[0]} 4H${xs[count - 1]}`,
          ...xs.map((x) => `M${x} 4V10`),
        ].join(' ')}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeDasharray="2 3"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function Jar({
  reserve,
  currentMonth,
}: {
  reserve: ReserveDto
  currentMonth: string
}) {
  const color = envelopeColor(reserve)
  const Icon = categoryIconComponent(reserve.icon ?? 'piggy-bank')
  const ratio = fillRatio(reserve)
  const low = ratio < LOW_FILL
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
      className="focus-visible:ring-ring group block rounded-2xl text-center outline-none focus-visible:ring-2"
    >
      <span
        className="glass-card relative block h-44 overflow-hidden rounded-t-xl rounded-b-2xl"
        style={noTarget ? { backgroundImage: HATCHED } : undefined}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 transition-[height]"
          style={{
            height: `${ratio * 100}%`,
            background: `linear-gradient(color-mix(in srgb, ${color} 62%, transparent), ${color})`,
          }}
        />
        <Icon
          aria-hidden
          className="absolute top-2.5 left-1/2 size-5 -translate-x-1/2"
          style={{ color }}
        />
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-x-0 grid place-items-center text-sm font-semibold tabular-nums',
            low ? 'text-muted-foreground' : 'bottom-2 text-white',
          )}
          // A low fill: the rank sits just above it.
          style={low ? { bottom: `calc(${ratio * 100}% + 0.3rem)` } : undefined}
        >
          {full ? <CheckIcon className="size-4" /> : reserve.rank}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="mt-1.5 line-clamp-2 text-[0.68rem] leading-tight font-semibold break-normal"
      >
        {reserve.name}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'block text-[0.68rem] tabular-nums',
          reserve.late
            ? 'text-chart-over font-medium'
            : 'text-muted-foreground',
        )}
      >
        {when}
      </span>
    </Link>
  )
}
