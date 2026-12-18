import { CategoryIcon, cn, formatWholeEuros, ItemRow, Meter } from '@capi/ui'
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronRightIcon,
  CircleHelpIcon,
} from 'lucide-react'
import type { MonthReportDto, ReportCategoryDto } from '#/api/types.gen'
import { Link } from '@tanstack/react-router'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'

/** Categories listed under the answer. */
const TOP_CATEGORIES = 5

const categoryName = (category: { name: string | null }) =>
  category.name ?? 'Sans catégorie'

/** What a month's report says at a glance (#541). */
export function answerFigures(report: MonthReportDto) {
  const expenses = report.categories.filter((c) => c.kind === 'expense')
  const budgeted = expenses.filter((c) => c.targetCents !== null)
  return {
    previousExpenseCents: expenses.reduce(
      (sum, c) => sum + c.previousAmountCents,
      0,
    ),
    budget:
      budgeted.length === 0
        ? null
        : {
            spentCents: budgeted.reduce((sum, c) => sum + c.amountCents, 0),
            targetCents: budgeted.reduce((sum, c) => sum + c.targetCents!, 0),
          },
    plannedIncomeCents:
      report.plan && report.plan.plannedIncomeCents > 0
        ? report.plan.plannedIncomeCents
        : null,
  }
}

/** An amount up or down against the month before, green when it is good. */
function Delta({ cents, good }: { cents: number; good: boolean }) {
  if (cents === 0) return null
  const Arrow = cents < 0 ? ArrowDownIcon : ArrowUpIcon
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums',
        good
          ? 'bg-chart-delta-good/10 text-chart-delta-good'
          : 'bg-chart-delta-bad/10 text-chart-delta-bad',
      )}
    >
      <Arrow aria-hidden className="size-[0.7rem]" />
      <span className="sr-only">
        {cents < 0 ? 'en baisse de ' : 'en hausse de '}
      </span>
      {formatWholeEuros(Math.abs(cents))}
    </span>
  )
}

/** The budgeted categories' spending against their targets, titled. */
export function MonthBudget({ report }: { report: MonthReportDto }) {
  const { budget } = answerFigures(report)
  if (!budget) return null
  return (
    <section aria-labelledby="month-budget-title" className="space-y-1.5">
      <SectionTitle
        id="month-budget-title"
        title="Budget"
        end={
          <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
            {formatWholeEuros(budget.spentCents)}{' '}
            <span className="text-muted-foreground font-normal">
              / {formatWholeEuros(budget.targetCents)}
            </span>
          </span>
        }
      />
      <div className="glass-card rounded-card p-4">
        <Meter
          label="Budget dépensé"
          value={budget.spentCents}
          max={Math.max(budget.targetCents, 1)}
          size="md"
          track="glass"
          color={
            budget.spentCents > budget.targetCents
              ? 'var(--chart-delta-bad)'
              : 'var(--primary)'
          }
        />
      </div>
    </section>
  )
}

/**
 * The largest expense categories, each against the month before (and over
 * its target in red). E: the title on the page with « Tout voir » (the whole
 * report) level with it, then one card per category, opening its operations
 * of the month.
 */
export function TopCategories({
  report,
  month,
  onShowAll,
}: {
  report: MonthReportDto
  month: string
  onShowAll: () => void
}) {
  const expenses = report.categories
    .filter((c) => c.kind === 'expense' && c.amountCents > 0)
    .sort((a, b) => b.amountCents - a.amountCents)
  if (expenses.length === 0) return null
  return (
    <section aria-labelledby="top-categories-title" className="space-y-1.5">
      <SectionTitle
        id="top-categories-title"
        title="Catégories"
        end={
          <button
            type="button"
            onClick={onShowAll}
            className="bg-glass-fill hover:bg-muted focus-visible:ring-ring/50 pointer-coarse:touch-hitbox relative inline-flex shrink-0 items-center gap-0.5 rounded-full py-0.5 pr-1.5 pl-2.5 text-xs font-semibold outline-none focus-visible:ring-[3px]"
          >
            Tout voir
            <ChevronRightIcon aria-hidden className="size-3.5" />
          </button>
        }
      />
      <ul className="space-y-2">
        {expenses.slice(0, TOP_CATEGORIES).map((category) => (
          <CategoryLine
            key={category.categoryId ?? 'none'}
            category={category}
            month={month}
          />
        ))}
      </ul>
    </section>
  )
}

function CategoryLine({
  category,
  month,
}: {
  category: ReportCategoryDto
  month: string
}) {
  const over =
    category.targetCents !== null && category.amountCents > category.targetCents
  return (
    <li>
      <ItemRow
        asChild
        variant="card"
        leading={
          <CategoryIcon
            icon={category.icon}
            color={category.color}
            fallback={category.categoryId === null ? CircleHelpIcon : undefined}
          />
        }
        title={categoryName(category)}
        amount={
          <span className={cn(over && 'text-chart-delta-bad')}>
            {formatWholeEuros(category.amountCents)}
          </span>
        }
        // Under the name, so a long name keeps its width beside the amount.
        subtitle={
          <Delta
            cents={category.amountCents - category.previousAmountCents}
            good={category.amountCents <= category.previousAmountCents}
          />
        }
      >
        <Link
          to={ROUTES.transactions}
          search={{ month, category: category.categoryId ?? 'none' }}
        />
      </ItemRow>
    </li>
  )
}
