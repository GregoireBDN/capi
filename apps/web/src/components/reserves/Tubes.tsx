import { CheckIcon, FlagIcon, PlusIcon } from 'lucide-react'
import type { ReserveDto } from '#/api/types.gen'
import { EnvelopeIcon, envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'
import { cn } from '@capi/ui/lib/utils'
import { fillRatio, fullText } from './format'

/**
 * The reserves (#1075; « L · La course », #1095): one card per reserve in
 * the plan's order: its name and its part of the month « +102 € », « held
 * / target » on the right, then its lane: its icon stands as far as it
 * holds towards the flag of its target (a check once full), and the month
 * it arrives under it (late in `chart-over`). A tap sets its part. Then
 * « Nouvelle réserve », a bare button.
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
      <ol className="space-y-2" aria-label="Réserves">
        {reserves.map((reserve) => (
          <li key={reserve.envelopeId}>
            <ReserveRow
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
        className="text-primary focus-visible:ring-ring -ml-1 flex min-h-11 items-center gap-1.5 rounded-2xl px-2 font-semibold outline-none focus-visible:ring-2 [&_svg]:size-5"
      >
        <PlusIcon aria-hidden />
        Nouvelle réserve
      </button>
    </div>
  )
}

/** Where the runner stands on its lane, never off either end. */
const RUNNER = '2.25rem'

function ReserveRow({
  reserve,
  currentMonth,
  onClick,
}: {
  reserve: ReserveDto
  currentMonth: string
  onClick: () => void
}) {
  const color = envelopeColor(reserve)
  const ratio = fillRatio(reserve)
  const full = reserve.monthsToFull === 0
  const when = reserve.fullMonth ? fullText(reserve, currentMonth) : null
  const gets = reserve.plannedCents > 0
  const held = formatWholeEuros(reserve.totalCents)
  const target =
    reserve.targetCents === null ? null : formatWholeEuros(reserve.targetCents)
  const label = rowLabel(reserve, when)
  // The runner's centre, from the lane's start to its flag.
  const at = `calc(${RUNNER} / 2 + (100% - ${RUNNER}) * ${ratio})`
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}. Régler`}
      className="card-surface focus-visible:ring-ring block w-full space-y-2 rounded-2xl px-3 pt-2.5 pb-3 text-left outline-none focus-visible:ring-2"
    >
      <span aria-hidden="true" className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {reserve.name}
        </span>
        <MonthPart reserve={reserve} color={color} />
      </span>
      {/* « L · La course » (the owner, #1095): each reserve runs its lane
          towards its flag, its icon where it stands, the lane behind it
          in its colour. */}
      <span
        aria-hidden="true"
        className="relative block h-9 rounded-full"
        style={{ background: `color-mix(in oklab, ${color} 12%, transparent)` }}
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `calc(${at} + ${RUNNER} / 2)`,
            background: `linear-gradient(90deg, color-mix(in oklab, ${color} 10%, transparent), color-mix(in oklab, ${color} 38%, transparent))`,
          }}
        />
        {/* The lane's dashed middle line, from the runner to the flag. */}
        <span
          className="absolute top-1/2 right-10 border-t-2 border-dashed opacity-40"
          style={{
            left: `calc(${at} + ${RUNNER} / 2 + 0.2rem)`,
            borderColor: color,
          }}
        />
        {target !== null && (
          <span
            className={cn(
              'absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-full [&_svg]:size-4',
              full ? 'text-white' : 'bg-card',
            )}
            style={full ? { background: color } : { color }}
          >
            {full ? <CheckIcon /> : <FlagIcon />}
          </span>
        )}
        {!full && (
          <span
            className="ring-card absolute top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-white ring-2 [&_svg]:size-[1.05rem]"
            style={{
              left: at,
              background: color,
              boxShadow: `0 6px 12px -6px ${color}`,
            }}
          >
            <EnvelopeIcon envelope={reserve} />
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className="flex items-baseline gap-2 text-xs whitespace-nowrap tabular-nums"
      >
        <span className="min-w-0 flex-1 truncate">
          <span className="font-bold">{held}</span>
          {target !== null && (
            <span className="text-muted-foreground"> / {target}</span>
          )}
        </span>
        {when && !full && gets && (
          <span
            className={cn(
              'shrink-0',
              reserve.late
                ? 'text-chart-over font-semibold'
                : 'text-muted-foreground',
            )}
          >
            arrivée {when}
          </span>
        )}
      </span>
    </button>
  )
}

/** « +102 € », « — » for nothing, a check when full. */
function MonthPart({ reserve, color }: { reserve: ReserveDto; color: string }) {
  if (reserve.monthsToFull === 0) {
    return <CheckIcon className="size-4 shrink-0" style={{ color }} />
  }
  if (reserve.plannedCents <= 0) {
    return <span className="text-muted-foreground shrink-0 text-sm">—</span>
  }
  return (
    <span
      className="shrink-0 text-sm font-bold whitespace-nowrap tabular-nums"
      style={{ color }}
    >
      +{formatWholeEuros(reserve.plannedCents)}
    </span>
  )
}

/** What a screen reader hears for a row. */
function rowLabel(reserve: ReserveDto, when: string | null): string {
  const full = reserve.monthsToFull === 0
  const held = formatWholeEuros(reserve.totalCents)
  const target =
    reserve.targetCents === null ? null : formatWholeEuros(reserve.targetCents)
  return [
    reserve.name,
    target ? `${held} sur ${target}` : held,
    full
      ? 'plein'
      : reserve.plannedCents > 0
        ? `${formatWholeEuros(reserve.plannedCents)} par mois`
        : 'rien par mois',
    when && !full ? `plein en ${when}` : null,
  ]
    .filter(Boolean)
    .join(', ')
}
