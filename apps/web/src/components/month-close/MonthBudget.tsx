import type { MonthReportDto } from '#/api/types.gen'
import { FigureBar } from '#/components/amount'
import { SectionTitle } from '#/components/shared'
import { formatWholeEuros } from '@capi/shared/money'
import { monthBudget, monthBudgetBar } from '@capi/shared/month-answer'

const TITLE_ID = 'month-budget-title'

/**
 * The budgeted categories' spending against their targets, the target level
 * with the title: Budget's own bar with its amounts in it (#1814), what was
 * spent then what is left.
 */
export function MonthBudget({ report }: { report: MonthReportDto }) {
  const budget = monthBudget(report)
  if (!budget) return null
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle
        id={TITLE_ID}
        title="Budget"
        tight
        end={
          <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
            {formatWholeEuros(budget.targetCents)}
          </span>
        }
      />
      <FigureBar
        label="Budget dépensé"
        color="var(--primary)"
        bar={monthBudgetBar(budget)}
      />
    </section>
  )
}
