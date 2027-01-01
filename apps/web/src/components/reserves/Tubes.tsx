import { CheckIcon, PlusIcon } from 'lucide-react'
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
import { useHold } from '#/components/shared'
import type { useSortable } from '#/components/shared'
import { useReservesOrder } from './use-reserves-order'

/**
 * The reserves (#1075): one card per reserve in the plan's order: its icon
 * or flag, its name and its part of the month « +102 € » (a check once
 * full), then one thick bar: what it holds in the solid part, the month it
 * arrives (late in `chart-over`) and its target in the pale one. A tap sets
 * its part. No grip (the owner, 2027-01-01): while `arranging` (the key by
 * the title, or a pointer held on a card) the cards tremble as a phone's
 * home screen and one dragged, or ↑ ↓ on it, moves (#1274). Then « Nouvelle
 * réserve », the app's quiet key (#1553).
 */
export function Tubes({
  reserves,
  currentMonth,
  arranging,
  onArrange,
  onShare,
  onCreate,
}: {
  reserves: readonly ReserveDto[]
  currentMonth: string
  arranging: boolean
  /** A pointer held on a card that moves. */
  onArrange: () => void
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
            <li key={reserve.envelopeId} ref={row?.ref} style={row?.style}>
              <ReserveRow
                reserve={reserve}
                currentMonth={currentMonth}
                onClick={() => onShare(reserve)}
                onHold={moves ? onArrange : undefined}
                move={
                  moves && arranging
                    ? {
                        ...sortable.handle(index),
                        'aria-label': `Déplacer ${reserve.name}, ${index + 1}`,
                        'aria-describedby': helpId,
                        dragging: row?.dragging ?? false,
                        odd: index % 2 === 1,
                      }
                    : undefined
                }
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

/** What a card takes while the cards are put in order. */
type Move = ReturnType<ReturnType<typeof useSortable>['handle']> & {
  'aria-label': string
  'aria-describedby': string
  dragging: boolean
  /** Every other card trembles the other way. */
  odd: boolean
}

function ReserveRow({
  reserve,
  currentMonth,
  onClick,
  onHold,
  move,
}: {
  reserve: ReserveDto
  currentMonth: string
  onClick: () => void
  /** A pointer held on it: the cards are put in order. */
  onHold?: () => void
  /** Set while they are: it trembles and is dragged whole. */
  move?: Move
}) {
  const hold = useHold(() => onHold?.())
  const { dragging = false, odd = false, ...moving } = move ?? {}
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
      onClick={() => {
        if (!hold.held() && !move) onClick()
      }}
      aria-label={`${reserveLabel(reserve, currentMonth)}. Régler`}
      {...(move ? moving : onHold ? hold.handlers : {})}
      data-arranging={move ? '' : undefined}
      className={cn(
        'card-surface focus-visible:ring-ring block w-full space-y-2 rounded-card px-3 pt-2.5 pb-3 text-left outline-none transition-shadow select-none [-webkit-touch-callout:none] focus-visible:ring-2',
        move &&
          'cursor-grab touch-none animate-[arrange-wiggle_0.14s_ease-in-out_infinite_alternate] motion-reduce:animate-none md:[--wiggle:0.12deg]',
        move && odd && '[animation-direction:alternate-reverse]',
        dragging &&
          'shadow-glass-lg ring-primary/50 animate-none cursor-grabbing ring-2',
      )}
    >
      <span aria-hidden="true" className="flex items-center gap-2">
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
