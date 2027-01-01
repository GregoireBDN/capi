import { Card, cn } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import type {
  MonthPeriodDto,
  MonthReportDto,
  ReportCategoryDto,
} from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { ROW, TEXT } from './row'
import { formatWholeEuros } from '@capi/shared/money'
import { monthColumns } from '@capi/shared/month-answer'
import {
  categoryLine,
  categoryName,
  spentCategories,
  TOP_CATEGORIES,
} from '@capi/shared/month-review'

const TITLE_ID = 'month-spending-title'

/** A pale key at the foot of the card: to the whole of it. */
const KEY =
  'bg-primary/15 text-primary hover:bg-primary/20 focus-visible:ring-ring/50 flex min-h-[44px] flex-1 items-center justify-center rounded-full px-2 text-sm font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] max-[360px]:text-xs'

/**
 * « Dépenses » (#1900): the largest expense categories in one white card,
 * two columns of figures, the month before and this one; no icon and no
 * colour. A row opens its operations of the month, the foot the whole
 * report and « Répartition ».
 */
export function MonthSpending({
  report,
  period,
  onShowAll,
}: {
  report: MonthReportDto
  period: MonthPeriodDto
  onShowAll: () => void
}) {
  const { month } = report
  const rows = spentCategories(report).slice(0, TOP_CATEGORIES)
  const keys = (
    <div className="flex gap-2">
      <button type="button" className={KEY} onClick={onShowAll}>
        Tout voir
      </button>
      <Link to={ROUTES.moneyFlow} search={{ month }} className={KEY}>
        Répartition
      </Link>
    </div>
  )
  if (rows.length === 0) return keys
  const heads = monthColumns(month, period)
  // The month's column is as wide as its longest amount: its head sits on it.
  const longest = Math.max(
    ...rows.map((row) => formatWholeEuros(row.amountCents).length),
  )
  const width = `${(Math.max(longest, 4) * 0.55).toFixed(2)}em`
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle
        id={TITLE_ID}
        title="Dépenses"
        tight
        end={
          <span
            aria-hidden
            className={cn('flex pr-3 text-right whitespace-nowrap', TEXT)}
          >
            <span className="text-muted-foreground">{heads.before}</span>
            <span className="font-semibold" style={{ width }}>
              {heads.now}
            </span>
          </span>
        }
      />
      <Card className="gap-1 px-2 py-2">
        <ul>
          {rows.map((category) => (
            <SpendingRow
              key={category.categoryId ?? 'none'}
              category={category}
              month={month}
              before={heads.before}
              width={width}
            />
          ))}
        </ul>
        <div className="px-1 pb-1">{keys}</div>
      </Card>
    </section>
  )
}

function SpendingRow({
  category,
  month,
  before,
  width,
}: {
  category: ReportCategoryDto
  month: string
  /** The first column's head, said by readers with its amount. */
  before: string
  width: string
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
        <span className="text-muted-foreground whitespace-nowrap tabular-nums">
          <span className="sr-only">{before} </span>
          {formatWholeEuros(category.previousAmountCents)}
        </span>
        <span
          className="text-right font-semibold whitespace-nowrap tabular-nums"
          style={{ minWidth: width }}
        >
          <span className="sr-only">ce mois </span>
          {formatWholeEuros(category.amountCents)}
          {over && <span className="sr-only">, au-dessus du budget</span>}
        </span>
      </Link>
    </li>
  )
}
