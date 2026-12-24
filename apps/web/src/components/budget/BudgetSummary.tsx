import { AnswerFigure } from '@capi/ui'
import type {
  BudgetMonthDto,
  MonthPeriodDto,
  SharedBudgetMonthDto,
} from '#/api/types.gen'
import { PeriodLabelNote } from '#/components/month'
import { budgetTotals } from '@capi/shared/budget'
import { formatWholeEuros } from '@capi/shared/money'
import { BudgetTalkBar } from './BudgetTalkBar'

/**
 * Budget's big figure (#434, the owner's « A. Le chiffre réponse »): what
 * is left to spend this month (or the overrun), the budget's own share
 * against its targets (what envelopes paid is theirs, #430), and how far
 * the figures go. The lines over their target show in the list, not here
 * (owner, 2026-12-11: too much at the top). What lies outside the budget is
 * the « Hors budget » card's; what was spent per category, Mouvements'.
 */
export function BudgetSummary({
  data,
  period,
  shared = [],
}: {
  data: BudgetMonthDto
  /** How far the month's figures go: a few words beside the label. */
  period?: MonthPeriodDto
  /**
   * The month of each shared budget with lines (#562, « A · Section »):
   * counted in the big figure (the « dont … avec … » line under it left,
   * the owner, 2026-12-15: its section says it).
   */
  shared?: readonly SharedBudgetMonthDto[]
}) {
  const totals = budgetTotals(data, shared)
  const over = totals.remainingCents < 0
  return (
    <AnswerFigure
      data-slot="budget-answer"
      label={
        <>
          {over ? 'Dépassement' : 'Reste à dépenser'}
          <PeriodLabelNote period={period} />
        </>
      }
      value={formatWholeEuros(Math.abs(totals.remainingCents))}
      tone={over ? 'bad' : 'neutral'}
    >
      {/* One bar that says it all (the owner's « A · Barre parlante »,
          2026-12-15, like the dashboard's « Le mois »): what was paid out
          of the budget written in its fill, the target at its end. */}
      <BudgetTalkBar
        spentCents={totals.spentCents}
        targetCents={totals.targetCents}
      />
    </AnswerFigure>
  )
}
