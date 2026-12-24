import { budgetTotals } from '@capi/shared/budget'
import { currentMonth } from '@capi/shared/calendar'
import { formatWholeEuros } from '@capi/shared/money'
import { periodPill } from '@capi/shared/period'
import type { BudgetMonthDto, SharedBudgetMonthDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
import { TalkBar } from './TalkBar'

/**
 * Budget's answer (#434, « Suis-je dans mes objectifs ? »): what is left to
 * spend this month, or the overrun, the shared budgets' lines counted in;
 * how far the figures go as a few words beside its label; then the bar that
 * says what was paid.
 */
export function Summary({
  data,
  shared,
}: {
  data: BudgetMonthDto
  /** The month of each shared budget with lines (#562). */
  shared: readonly SharedBudgetMonthDto[]
}) {
  const totals = budgetTotals(data, shared)
  const over = totals.remainingCents < 0
  // The month is over the page: « mois en cours » is left out.
  const until = periodPill(data.period, currentMonth())?.text.split(' · ')[0]
  const label = over ? 'Dépassement' : 'Reste à dépenser'
  return (
    <BigFigure
      label={until ? `${label} · ${until}` : label}
      value={formatWholeEuros(Math.abs(totals.remainingCents))}
      tone={over ? 'bad' : 'plain'}
    >
      <TalkBar
        spentCents={totals.spentCents}
        targetCents={totals.targetCents}
      />
    </BigFigure>
  )
}
