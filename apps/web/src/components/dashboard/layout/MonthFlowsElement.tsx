import { AnswerFigure, cn } from '@capi/ui'
import { ArrowDownLeftIcon, ArrowUpRightIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { DashboardOverviewDto } from '#/api/types.gen'
import { formatSignedWholeEuros, formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { ElementTitle } from './element-card'
import { ElementCard, Quiet } from './elements'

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
            tone={saved > 0 ? 'good' : 'neutral'}
            value={formatSignedWholeEuros(saved)}
          />
        </dd>
        <FlowBar income={income} expense={expense} />
      </dl>
    </section>
  )
}

/**
 * One thick bar where money in and money out pull against each other (the
 * owner, 2026-12-12: « les 2 dans la même barre, qui se combattent »): green
 * from the left, orange from the right, each part as wide as its share of
 * in + out but never narrower than its amount, which is written in it with
 * its arrow (« C · Barre parlante », 2026-12-14).
 */
function FlowBar({ income, expense }: { income: number; expense: number }) {
  const total = income + expense
  if (total === 0) return null
  return (
    <div
      data-testid="month-bar"
      className="mt-3 flex h-11 gap-1 text-sm font-bold [&_svg]:size-4 [&_svg]:shrink-0"
    >
      {income > 0 && (
        <FlowPart
          label="Revenus"
          cents={income}
          share={income / total}
          fill="var(--chart-income)"
          icon={<ArrowDownLeftIcon aria-hidden />}
        />
      )}
      {expense > 0 && (
        <FlowPart
          label="Dépenses"
          cents={expense}
          share={expense / total}
          fill="var(--chart-expense)"
          icon={<ArrowUpRightIcon aria-hidden />}
          end
        />
      )}
    </div>
  )
}

function FlowPart({
  label,
  cents,
  share,
  fill,
  icon,
  end = false,
}: {
  label: string
  cents: number
  share: number
  fill: string
  icon: ReactNode
  /** Money out: from the right, its amount before its arrow. */
  end?: boolean
}) {
  return (
    <div
      className={cn(
        // Dark ink on both vivid colours, in light and dark.
        'text-card-foreground dark:text-background flex min-w-max items-center gap-1 rounded-full px-3 whitespace-nowrap tabular-nums',
        end && 'flex-row-reverse',
      )}
      style={{ flex: `${share} 1 0%`, backgroundColor: fill }}
    >
      {icon}
      <dt className="sr-only">{label}</dt>
      <dd>{formatWholeEuros(cents)}</dd>
    </div>
  )
}
