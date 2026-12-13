import { ChevronRightIcon } from 'lucide-react'
import type { ReservesDto } from '#/api/types.gen'
import { envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'

/**
 * The head of the plan (#1075, the owner's « A · Lignes »): one row
 * « Chaque mois  600 € › » that opens the amount's sheet (no pencil, no
 * badge: his ask), then one bar split in each reserve's colour by what it
 * gets next month. The reserves follow in the same card.
 */
export function PlanHead({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  const parts = plan.reserves.filter((r) => r.plannedCents > 0)
  const given = parts.reduce((sum, r) => sum + r.plannedCents, 0)
  const rest = Math.max((plan.monthlyCents ?? 0) - given, 0)
  return (
    <section aria-label="Chaque mois" className="space-y-3">
      <button
        type="button"
        onClick={onMonthly}
        aria-label={
          monthly
            ? `Chaque mois ${formatWholeEuros(plan.monthlyCents!)}, régler`
            : 'Choisir le montant par mois'
        }
        className="focus-visible:ring-ring flex w-full items-center gap-2 rounded-2xl py-1 text-left outline-none focus-visible:ring-2"
      >
        <span className="text-muted-foreground flex-1 whitespace-nowrap">
          Chaque mois
        </span>
        <span className="text-3xl font-bold whitespace-nowrap tabular-nums max-[352px]:text-2xl">
          {monthly ? formatWholeEuros(plan.monthlyCents!) : '—'}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-5 shrink-0"
        />
      </button>
      {monthly && (
        <div
          aria-hidden="true"
          className="bg-muted flex h-3 w-full gap-0.5 overflow-hidden rounded-full"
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
      )}
    </section>
  )
}
