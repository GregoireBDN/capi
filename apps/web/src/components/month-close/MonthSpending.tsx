import { Card, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import type { MonthReportDto, ReportCategoryDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { ROW, TEXT } from './row'
import { formatWholeEuros } from '@capi/shared/money'
import { FLOW_TITLE } from '@capi/shared/money-flow'
import {
  categoryLine,
  categoryName,
  spentCategories,
  TOP_CATEGORIES,
} from '@capi/shared/month-review'

const TITLE_ID = 'month-spending-title'

const PALE =
  'bg-primary/15 text-primary hover:bg-primary/20 focus-visible:ring-ring/50 flex items-center justify-center rounded-full text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px]'

/**
 * « Dépenses » (#1900): the month's largest expense categories in one white
 * card, a name and an amount, no icon and no colour (the owner, 2027-01-01,
 * of a column for the month before: « je pense qu'il n'y a pas besoin »). A
 * row opens its operations of the month, « Voir › » the whole report, the
 * foot where the month's money went.
 */
export function MonthSpending({
  report,
  onShowAll,
}: {
  report: MonthReportDto
  onShowAll: () => void
}) {
  const { month } = report
  const rows = spentCategories(report).slice(0, TOP_CATEGORIES)
  const flow = (
    <Link
      to={ROUTES.moneyFlow}
      search={{ month }}
      className={cn(PALE, 'min-h-[44px] px-4')}
    >
      {FLOW_TITLE}
    </Link>
  )
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle
        id={TITLE_ID}
        title="Dépenses"
        tight
        end={
          <button
            type="button"
            aria-label="Voir toutes les dépenses"
            className={cn(PALE, 'touch-hitbox h-[31px] pr-1.5 pl-3')}
            onClick={onShowAll}
          >
            Voir
            <ChevronRightIcon aria-hidden className="size-4" />
          </button>
        }
      />
      {rows.length === 0 ? (
        flow
      ) : (
        <Card className="gap-1 px-2 py-2">
          <ul>
            {rows.map((category) => (
              <SpendingRow
                key={category.categoryId ?? 'none'}
                category={category}
                month={month}
              />
            ))}
          </ul>
          <div className="px-1 pb-1">{flow}</div>
        </Card>
      )}
    </section>
  )
}

function SpendingRow({
  category,
  month,
}: {
  category: ReportCategoryDto
  month: string
}) {
  const { over } = categoryLine(category)
  return (
    <li>
      <Link
        to={ROUTES.transactions}
        search={{ month, category: category.categoryId ?? 'none' }}
        className={cn(ROW, TEXT)}
      >
        <span className="min-w-0 flex-1 leading-tight break-words hyphens-auto">
          {categoryName(category)}
        </span>
        <span className="font-semibold whitespace-nowrap tabular-nums">
          {formatWholeEuros(category.amountCents)}
          {over && <span className="sr-only">, au-dessus du budget</span>}
        </span>
      </Link>
    </li>
  )
}
