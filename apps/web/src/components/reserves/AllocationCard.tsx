import { Card, CardContent, cn } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MinusIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import {
  EnvelopeAvatar,
  FreeAvatar,
  HATCHED,
} from '#/components/envelopes/EnvelopeAvatar'
import { envelopeColor } from '#/components/envelopes/format'
import { envelopeErrorMessage } from '#/components/envelopes/queries'
import { formatWholeEuros } from '#/lib/money'
import { reservesKey, setReserveAllocation } from './queries'

/** One tap on − / +. */
export const ALLOCATION_STEP_CENTS = 50_00

/**
 * « Répartition » (#996, block 4): how the month's amount is split, one
 * bar, then a row per reserve with − / + by 50 €; what no reserve takes
 * (« Le reste ») goes down the tubes in order. Each tap is saved.
 */
export function AllocationCard({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const queryClient = useQueryClient()
  const monthly = Math.max(plan.monthlyCents ?? 0, 0)
  const rest = Math.max(monthly - plan.allocatedCents, 0)
  const save = useMutation({
    mutationFn: ({ id, cents }: { id: string; cents: number }) =>
      setReserveAllocation(id, cents === 0 ? null : cents),
    onSuccess: (next) => queryClient.setQueryData(reservesKey, next),
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })
  const open = plan.reserves.filter((r) => r.monthsToFull !== 0)
  const segments = open.filter((r) => (r.monthlyCents ?? 0) > 0)

  return (
    <Card aria-labelledby="reserves-allocation">
      <CardContent className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="reserves-allocation" className="font-semibold">
            <button
              type="button"
              onClick={onMonthly}
              className="focus-visible:ring-ring touch-hitbox relative rounded-md tabular-nums outline-none focus-visible:ring-2"
            >
              {formatWholeEuros(monthly)} / mois
            </button>
          </h2>
          <span className="text-muted-foreground text-sm">Répartition</span>
        </div>
        <div
          aria-hidden="true"
          className="bg-muted flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
        >
          {segments.map((r) => (
            <span
              key={r.envelopeId}
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{
                flexGrow: r.monthlyCents ?? 0,
                flexBasis: 0,
                background: envelopeColor(r),
              }}
            />
          ))}
          {rest > 0 && (
            <span
              className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ flexGrow: rest, flexBasis: 0, background: HATCHED }}
            />
          )}
        </div>
        <ul className="space-y-2" aria-label="Part de chaque réserve">
          {open.map((reserve) => (
            <AllocationRow
              key={reserve.envelopeId}
              reserve={reserve}
              room={Math.max(monthly - plan.allocatedCents, 0)}
              busy={save.isPending}
              onChange={(cents) =>
                save.mutate({ id: reserve.envelopeId, cents })
              }
            />
          ))}
          <li className="flex items-center gap-2">
            <FreeAvatar size="sm" className="max-[352px]:hidden" />
            <span className="min-w-0 flex-1 truncate font-medium">
              Le reste
            </span>
            <span className="text-muted-foreground font-semibold whitespace-nowrap tabular-nums">
              {formatWholeEuros(rest)}
            </span>
          </li>
        </ul>
      </CardContent>
    </Card>
  )
}

function AllocationRow({
  reserve,
  room,
  busy,
  onChange,
}: {
  reserve: ReserveDto
  /** What the month still has for a share: + adds at most this. */
  room: number
  busy: boolean
  onChange: (cents: number) => void
}) {
  const share = reserve.monthlyCents ?? 0
  const color = envelopeColor(reserve)
  return (
    <li className="flex items-center gap-2">
      <EnvelopeAvatar
        envelope={reserve}
        size="sm"
        className="max-[352px]:hidden"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{reserve.name}</span>
        <span
          className={cn(
            'block text-sm whitespace-nowrap tabular-nums',
            share === 0 ? 'text-muted-foreground' : 'font-semibold',
          )}
        >
          {formatWholeEuros(share)}
        </span>
      </span>
      <StepKey
        label={`− 50 € pour ${reserve.name}`}
        color={color}
        disabled={busy || share === 0}
        onClick={() => onChange(Math.max(0, share - ALLOCATION_STEP_CENTS))}
      >
        <MinusIcon />
      </StepKey>
      <StepKey
        label={`+ 50 € pour ${reserve.name}`}
        color={color}
        disabled={busy || room === 0}
        onClick={() => onChange(share + Math.min(ALLOCATION_STEP_CENTS, room))}
      >
        <PlusIcon />
      </StepKey>
    </li>
  )
}

/**
 * A − / + key of a row: 44px (the touch target) on the 22px root, a tint of
 * the reserve's colour, smaller than the editors' round keys so the name
 * keeps its room on a phone.
 */
function StepKey({
  label,
  color,
  disabled,
  onClick,
  children,
}: {
  label: string
  color: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'focus-visible:ring-ring grid size-8 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-40 [&_svg]:size-4',
      )}
      style={{
        background: `color-mix(in srgb, ${color} 14%, transparent)`,
        color,
      }}
    >
      {children}
    </button>
  )
}
