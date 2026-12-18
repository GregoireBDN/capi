import type { ReservesDto } from '#/api/types.gen'
import { envelopeColor } from '#/components/envelopes'
import { SectionTitle } from '#/components/shared'
import { formatWholeEuros } from '#/lib/money'
import { ChevronRightIcon } from 'lucide-react'

/**
 * The head of the plan (#1075, the owner's « A · Lignes »), in E (#1095):
 * « Chaque mois » as the section's title on the page and « 600 € › » at its
 * end, which opens the amount's sheet (no pencil, no badge: his ask). The
 * page's one big figure is « De côté », above.
 */
export function PlanTitle({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  return (
    <SectionTitle
      id="reserves-plan"
      title="Chaque mois"
      end={
        <button
          type="button"
          onClick={onMonthly}
          aria-label={
            monthly
              ? `Chaque mois ${formatWholeEuros(plan.monthlyCents!)}, régler`
              : 'Choisir le montant par mois'
          }
          className="focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative -mr-1 flex items-center gap-0.5 rounded-full py-1 pl-2 font-bold whitespace-nowrap tabular-nums outline-none focus-visible:ring-[3px]"
        >
          {monthly ? formatWholeEuros(plan.monthlyCents!) : '—'}
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-5 shrink-0"
          />
        </button>
      }
    />
  )
}

/**
 * One bar split in each reserve's colour by what it gets next month, at
 * the top of the plan's card. Nothing without a monthly amount.
 */
export function PlanBar({ plan }: { plan: ReservesDto }) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  if (!monthly) return null
  const parts = plan.reserves.filter((r) => r.plannedCents > 0)
  const given = parts.reduce((sum, r) => sum + r.plannedCents, 0)
  const rest = Math.max(plan.monthlyCents! - given, 0)
  return (
    <div
      aria-hidden="true"
      className="bg-muted flex h-3 w-full shrink-0 gap-0.5 overflow-hidden rounded-full"
    >
      {parts.map((r) => (
        <span
          key={r.envelopeId}
          className="h-full first:rounded-l-full last:rounded-r-full"
          style={{
            flexGrow: r.plannedCents,
            flexBasis: 0,
            background: envelopeColor(r),
          }}
        />
      ))}
      {rest > 0 && (
        <span style={{ flexGrow: rest, flexBasis: 0 }} className="h-full" />
      )}
    </div>
  )
}
