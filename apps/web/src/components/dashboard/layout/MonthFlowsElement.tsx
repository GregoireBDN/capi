import { AnswerFigure } from '@capi/ui'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { formatSignedWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { ElementTitle } from './element-card'
import { ElementCard, Quiet } from './elements'
import { FlowBar } from '#/components/shared'

/**
 * « Le mois » (#495 « B. Grand chiffre »; the owner's « B · Barre »,
 * 2026-12-12; out of its card since 2026-12-14, the owner's « C · Barre
 * parlante »): on the page under its title, what was saved this month
 * (transfers excluded) as the serif big figure, then one
 * thick bar where money in (green, from the left) and money out (orange, from
 * the right) pull against each other, each amount written in its own part.
 * The figure green, or ink when nothing was kept (never orange, nor red:
 * #959). Nothing while the month is empty.
 */
export function MonthFlowsElement({
  overview,
}: {
  overview: DashboardOverviewDto
}) {
  const { current, period } = overview
  const saved = current.netCents
  const income = current.incomeCents
  // Negative cents: shown as an amount spent.
  const expense = Math.abs(current.expenseCents)
  if (period.status === 'empty') {
    return (
      <ElementCard title="Le mois" to={ROUTES.budget}>
        <Quiet>Pas encore d’opérations</Quiet>
      </ElementCard>
    )
  }
  return (
    <section className="min-w-0 space-y-1.5">
      <ElementTitle title="Le mois" to={ROUTES.budget} />
      <dl className="px-1">
        {/* The figure alone, no piggy bank (owner, 2026-12-14: « ne sert
            pas à grand chose »). */}
        <dt className="sr-only">Épargne</dt>
        <dd data-testid="month-saved">
          <AnswerFigure
            size="card"
            headName="Le mois"
            tone={saved > 0 ? 'good' : 'neutral'}
            value={formatSignedWholeEuros(saved)}
          />
        </dd>
        <FlowBar
          testId="month-bar"
          inCents={income}
          outCents={expense}
          inLabel="Revenus"
          outLabel="Dépenses"
        />
      </dl>
    </section>
  )
}
