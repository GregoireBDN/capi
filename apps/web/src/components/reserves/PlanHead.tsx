import { CheckIcon, PencilIcon } from 'lucide-react'
import type { ReservesDto } from '#/api/types.gen'
import { envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'
import { monthShort } from './format'

/**
 * The head of the plan (#1075, the owner's « B · Tout dans les tubes »):
 * « Chaque mois », the amount and a pencil key that changes it, what the
 * last complete month really moved to savings as a pill (green when it
 * reached the amount), then one bar split in each reserve's colour by what
 * it gets next month. The tubes follow in the same card.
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
  const last = plan.lastMoved
  const reached =
    last !== null && monthly && last.movedCents >= plan.monthlyCents!
  return (
    <section aria-label="Chaque mois" className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-muted-foreground text-sm whitespace-nowrap">
            Chaque mois
          </p>
          <button
            type="button"
            onClick={onMonthly}
            aria-label={
              monthly
                ? `${formatWholeEuros(plan.monthlyCents!)} par mois, changer`
                : 'Choisir le montant par mois'
            }
            className="text-primary focus-visible:ring-ring touch-hitbox relative flex items-center gap-2 rounded-md text-3xl font-bold whitespace-nowrap tabular-nums outline-none focus-visible:ring-2"
          >
            {monthly ? formatWholeEuros(plan.monthlyCents!) : '— €'}
            <span
              aria-hidden="true"
              className="bg-primary/12 grid size-8 place-items-center rounded-full [&_svg]:size-4"
            >
              <PencilIcon />
            </span>
          </button>
        </div>
        {last !== null && (
          <span
            className={
              reached
                ? 'bg-chart-3/15 text-chart-delta-good mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold whitespace-nowrap tabular-nums'
                : 'bg-muted text-muted-foreground mt-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold whitespace-nowrap tabular-nums'
            }
            aria-label={`Mis de côté en ${monthShort(last.month)} : ${formatWholeEuros(last.movedCents)}`}
          >
            {reached && <CheckIcon aria-hidden className="size-4" />}
            {monthShort(last.month)} {formatWholeEuros(last.movedCents)}
          </span>
        )}
      </div>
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
