import { CheckIcon, GripVerticalIcon, PlusIcon } from 'lucide-react'
import { useId } from 'react'
import type { ReserveDto } from '#/api/types.gen'
import { EnvelopeIcon, ENVELOPE_COLOR } from '#/components/envelopes'
import { formatWholeEuros } from '@capi/shared/money'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  fillRatio,
  fullText,
  monthPart,
  reserveLabel,
} from '@capi/shared/reserves'
import { useReservesOrder } from './use-reserves-order'

/**
 * The reserves (#1075): one card per reserve in the plan's order: its icon
 * or flag, its name and its part of the month « +102 € » (a check once
 * full), then one thick bar: what it holds in the solid part, the month it
 * arrives (late in `chart-over`) and its target in the pale one. A tap sets
 * its part, its handle moves it (#1274). Then « Nouvelle réserve », the
 * app's quiet key (#1553).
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
  const helpId = useId()
  const { sortable, canMove, announced } = useReservesOrder(reserves)
  return (
    <div className="space-y-3">
      <p id={helpId} className="sr-only">
        Glissez pour changer l’ordre, ou flèches haut et bas.
      </p>
      <ol
        className={cn('space-y-2', sortable.dragging && 'select-none')}
        aria-label="Réserves"
      >
        {reserves.map((reserve, index) => {
          const moves = canMove(index)
          const row = moves ? sortable.item(index) : undefined
          return (
            <li
              key={reserve.envelopeId}
              ref={row?.ref}
              style={row?.style}
              className={cn(
                'card-surface relative rounded-card transition-shadow',
                row?.dragging && 'shadow-glass-lg ring-primary/50 ring-2',
              )}
            >
              {moves && (
                <button
                  type="button"
                  aria-label={`Déplacer ${reserve.name}, ${index + 1}`}
                  aria-describedby={helpId}
                  {...sortable.handle(index)}
                  className={cn(
                    'text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-[5px] left-0 z-10 grid h-[44px] w-[44px] cursor-grab touch-none place-items-center rounded-card outline-none focus-visible:ring-2 [&_svg]:size-[20px]',
                    row?.dragging && 'text-primary cursor-grabbing',
                  )}
                >
                  <GripVerticalIcon aria-hidden />
                </button>
              )}
              <ReserveRow
                reserve={reserve}
                currentMonth={currentMonth}
                handled={moves}
                onClick={() => onShare(reserve)}
              />
            </li>
          )
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {announced}
      </p>
      <Button
        variant="secondary"
        iconStart={<PlusIcon />}
        className="text-primary w-full"
        onClick={onCreate}
      >
        Nouvelle réserve
      </Button>
    </div>
  )
}

function ReserveRow({
  reserve,
  currentMonth,
  handled,
  onClick,
}: {
  reserve: ReserveDto
  currentMonth: string
  /** Room beside the name for the handle that moves it. */
  handled: boolean
  onClick: () => void
}) {
  const color = ENVELOPE_COLOR
  const ratio = fillRatio(reserve)
  const full = reserve.monthsToFull === 0
  const when =
    reserve.fullMonth && !full && reserve.plannedCents > 0
      ? fullText(reserve, currentMonth)
      : null
  const held = formatWholeEuros(reserve.totalCents)
  const target =
    reserve.targetCents === null ? null : formatWholeEuros(reserve.targetCents)
  // What it holds is written in the solid part, when there is one.
  const solid = full || ratio > 0
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${reserveLabel(reserve, currentMonth)}. Régler`}
      className="focus-visible:ring-ring block w-full space-y-2 rounded-card px-3 pt-2.5 pb-3 text-left outline-none focus-visible:ring-2"
    >
      <span
        aria-hidden="true"
        className={cn('flex items-center gap-2', handled && 'pl-[22px]')}
      >
        <span
          className="grid size-[30px] shrink-0 place-items-center rounded-full text-white [&_svg]:size-[16px]"
          style={{ background: color }}
        >
          <EnvelopeIcon envelope={reserve} />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {reserve.name}
        </span>
        <MonthPart reserve={reserve} color={color} />
      </span>
      {/* « Les montants dans la barre » (the owner, 2027-01-01): one thick
          bar as on the envelope's page, what it holds in the solid part, the
          month it arrives and its target in the pale one. A part is never
          narrower than its words. */}
      <span
        aria-hidden="true"
        data-slot="reserve-bar"
        className="flex h-[44px] overflow-hidden rounded-[0.7rem] text-xs whitespace-nowrap tabular-nums"
      >
        {solid && (
          <span
            className="flex min-w-max items-center px-3 font-bold text-white max-[360px]:px-2"
            style={{ flex: `${full ? 1 : ratio} 1 0%`, background: color }}
          >
            {held}
          </span>
        )}
        {!full && (
          <span
            className="flex min-w-max items-center gap-2 px-3 max-[360px]:px-2"
            style={{
              flex: `${1 - ratio} 1 0%`,
              background: `color-mix(in srgb, ${color} 16%, var(--card))`,
            }}
          >
            {!solid && <span className="font-bold">{held}</span>}
            {when && (
              <span
                className={cn(
                  'max-[360px]:hidden',
                  reserve.late
                    ? 'text-chart-over font-semibold'
                    : 'text-muted-foreground',
                )}
              >
                {when}
              </span>
            )}
            {target !== null && (
              <span className="ml-auto font-semibold">{target}</span>
            )}
          </span>
        )}
      </span>
    </button>
  )
}

/** « +102 € », « — » for nothing, a check when full. */
function MonthPart({ reserve, color }: { reserve: ReserveDto; color: string }) {
  const part = monthPart(reserve)
  if (part === null) {
    return <CheckIcon className="size-4 shrink-0" style={{ color }} />
  }
  if (reserve.plannedCents <= 0) {
    return (
      <span className="text-muted-foreground shrink-0 text-sm">{part}</span>
    )
  }
  return (
    <span
      className="shrink-0 text-sm font-bold whitespace-nowrap tabular-nums"
      style={{ color }}
    >
      {part}
    </span>
  )
}
