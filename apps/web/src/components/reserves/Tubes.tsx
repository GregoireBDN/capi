import { CheckIcon, ChevronRightIcon, PlusIcon } from 'lucide-react'
import type { ReserveDto } from '#/api/types.gen'
import { EnvelopeAvatar, envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'
import { cn } from '@capi/ui/lib/utils'
import { fillRatio, fullText } from './format'

/**
 * The reserves (#1075, the owner's « A · Lignes »): one row per reserve in
 * the plan's order: its avatar, its name, a thin bar in its colour as far
 * as it holds, « held / target » under it; its part of the month
 * « +102 € » right of the name (the head says « Chaque mois ») and the
 * month it will be full right of the amounts (late in `chart-over`); « — »
 * when it gets nothing, a check when full; a chevron.
 * A tap on the row sets its part. Then « Nouvelle réserve ».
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
      <ol className="space-y-1" aria-label="Réserves">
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
        className="bg-primary/10 text-primary focus-visible:ring-ring flex h-[2.2rem] w-full items-center justify-center gap-1.5 rounded-2xl px-2.5 text-sm font-semibold outline-none focus-visible:ring-2 [&_svg]:size-4"
      >
        <PlusIcon aria-hidden />
        Nouvelle réserve
      </button>
    </div>
  )
}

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
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}. Régler`}
      className="focus-visible:ring-ring hover:bg-muted/40 flex w-full items-center gap-2.5 rounded-2xl py-2 text-left outline-none focus-visible:ring-2"
    >
      <EnvelopeAvatar envelope={reserve} className="max-[352px]:hidden" />
      <span aria-hidden="true" className="min-w-0 flex-1 space-y-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">
            {reserve.name}
          </span>
          <MonthPart reserve={reserve} color={color} />
        </span>
        {target !== null && (
          <span className="bg-muted block h-1.5 overflow-hidden rounded-full">
            <span
              className="block h-full rounded-full"
              style={{ width: `${ratio * 100}%`, background: color }}
            />
          </span>
        )}
        <span className="flex items-baseline gap-2 text-xs whitespace-nowrap tabular-nums">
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
              {when}
            </span>
          )}
        </span>
      </span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-5 shrink-0"
      />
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
