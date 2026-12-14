import { AnswerFigure } from '@capi/ui'
import type { ReservesDto } from '#/api/types.gen'
import { envelopeColor } from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'

/**
 * The head of the plan (#1075, the owner's « A · Lignes »; the big figure
 * since #1089, in its card): « Chaque mois » and « 600 € › », which opens
 * the amount’s sheet (no pencil, no badge: his ask), then one bar split in
 * each reserve's colour by what it gets next month. The reserves follow in the same card.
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
    <AnswerFigure
      aria-label="Chaque mois"
      label="Chaque mois"
      size="card"
      value={monthly ? formatWholeEuros(plan.monthlyCents!) : '—'}
      onOpen={onMonthly}
      openLabel={
        monthly
          ? `Chaque mois ${formatWholeEuros(plan.monthlyCents!)}, régler`
          : 'Choisir le montant par mois'
      }
    >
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
    </AnswerFigure>
  )
}
