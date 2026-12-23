import { AnswerFigure } from '@capi/ui'
import { ChevronRightIcon } from 'lucide-react'
import type { ReservesDto } from '#/api/types.gen'
import { formatWholeEuros } from '@capi/shared/money'

/**
 * The top of Réserves with « L · La course » (the owner, #1095): what all
 * the reserves hold, « De côté », as the page's big figure; beside it
 * « chaque mois +600 € › », a tap opens `MonthlySheet`. The race lanes
 * under it say where each reserve stands.
 */
export function PlanHead({
  plan,
  onMonthly,
}: {
  plan: ReservesDto
  onMonthly: () => void
}) {
  const monthly = plan.monthlyCents !== null && plan.monthlyCents > 0
  const held = plan.reserves.reduce(
    (sum, r) => sum + Math.max(r.totalCents, 0),
    0,
  )
  return (
    <AnswerFigure
      className="px-1"
      label="De côté"
      value={formatWholeEuros(held)}
      aside={
        <button
          type="button"
          onClick={onMonthly}
          aria-label={
            monthly
              ? `Chaque mois ${formatWholeEuros(plan.monthlyCents!)}, régler`
              : 'Choisir le montant par mois'
          }
          className="focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative -mr-1 rounded-xl px-1 text-right outline-none focus-visible:ring-[3px]"
        >
          <span className="text-muted-foreground block text-xs">
            chaque mois
          </span>
          <span className="text-primary flex items-center justify-end gap-0.5 text-lg font-bold whitespace-nowrap tabular-nums">
            {monthly ? `+${formatWholeEuros(plan.monthlyCents!)}` : 'Choisir'}
            <ChevronRightIcon aria-hidden className="size-5" />
          </span>
        </button>
      }
    />
  )
}
