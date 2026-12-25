import { maskAmount } from '@capi/ui/lib/discreet'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CategoryIcon,
  formatPercent,
  formatWholeEuros,
  ItemRow,
  Meter,
} from '@capi/ui'
import { CircleHelpIcon, DownloadIcon, TriangleAlertIcon } from 'lucide-react'
import type {
  MonthCloseDto,
  MonthReportDto,
  ReportCategoryDto,
  ReportChangeDto,
} from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { formatShortDay } from '@capi/shared/period'
import {
  categoryName,
  changeLabel,
  increaseText,
  incomeShortText,
  overBudgetText,
  planRows,
  reportHighlights,
  reportState,
  reportTitle,
  reportTotals,
} from '@capi/shared/month-review'
import { downloadReportCsv } from './csv'

/**
 * The month's report: the frozen one once the month is closed (with what
 * changed since), else the live figures. Totals, highlights (biggest
 * increases, over-budget categories, one-offs), spending per category and
 * notes; exported as CSV.
 */
export function MonthReport({ review }: { review: MonthCloseDto }) {
  const report = review.closedReport ?? review.report
  const { expenses, increases, overBudget, incomeShort } =
    reportHighlights(report)

  return (
    <section aria-labelledby="month-report-title" className="min-w-0">
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle id="month-report-title">
            {reportTitle(report.month)}
          </CardTitle>
          <CardDescription>{reportState(review.closedAt)}</CardDescription>
          <CardAction>
            <Button
              size="sm"
              outline
              variant="secondary"
              iconStart={<DownloadIcon />}
              onClick={() => downloadReportCsv(report)}
            >
              CSV
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-5 text-sm">
          {review.changes.length > 0 && <Changes changes={review.changes} />}

          <Totals report={report} />

          {report.plan && <PlanVsActual report={report} />}

          {incomeShort.length > 0 && (
            <Highlight title="Revenus en dessous du prévu">
              {incomeShort.map((c) => (
                <CategoryLine
                  key={`${c.kind}-${c.categoryId}`}
                  category={c}
                  value={incomeShortText(c)}
                  tone="bad"
                />
              ))}
            </Highlight>
          )}

          {increases.length > 0 && (
            <Highlight title="Plus fortes hausses">
              {increases.map((c) => (
                <CategoryLine
                  key={`${c.kind}-${c.categoryId}`}
                  category={c}
                  value={maskAmount(increaseText(c))}
                  tone="bad"
                />
              ))}
            </Highlight>
          )}
          {overBudget.length > 0 && (
            <Highlight title="Au-dessus du budget">
              {overBudget.map((c) => (
                <CategoryLine
                  key={`${c.kind}-${c.categoryId}`}
                  category={c}
                  value={overBudgetText(c)}
                  tone="bad"
                />
              ))}
            </Highlight>
          )}
          {report.oneOffs.length > 0 && (
            <Highlight title="Exceptionnels">
              {report.oneOffs.map((oneOff) => (
                <li
                  key={oneOff.transactionId}
                  className="flex flex-wrap justify-between gap-x-3"
                >
                  <span className="min-w-[7rem] flex-1 break-words">
                    {oneOff.label}{' '}
                    <span className="text-muted-foreground">
                      {formatShortDay(oneOff.date)}
                    </span>
                  </span>
                  <span className="ml-auto font-medium whitespace-nowrap tabular-nums">
                    {formatCents(oneOff.amountCents)}
                  </span>
                </li>
              ))}
            </Highlight>
          )}

          {expenses.length > 0 && <SpendingBars expenses={expenses} />}

          {report.notes && (
            <div className="space-y-1">
              <p className="font-medium">Notes</p>
              <p className="whitespace-pre-line">{report.notes}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}

function Totals({ report }: { report: MonthReportDto }) {
  const items = reportTotals(report).map((item) => ({
    ...item,
    detail:
      item.rate === null || item.rate === undefined
        ? undefined
        : formatPercent(item.rate),
  }))
  return (
    <dl className="grid grid-cols-2 gap-3">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-muted-foreground text-xs">{item.label}</dt>
          <dd className="text-base font-semibold whitespace-nowrap tabular-nums">
            {item.value}
            {item.detail && (
              <span className="text-muted-foreground text-sm font-normal">
                {' '}
                · {item.detail}
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * The plan against the month (#315): planned vs received income, planned
 * vs actual savings. Left out of reports frozen before planned income.
 */
function PlanVsActual({ report }: { report: MonthReportDto }) {
  const rows = planRows(report)
  if (rows.length === 0) return null
  return (
    <div className="space-y-1">
      <p className="font-medium">Prévu et réalisé</p>
      <ul className="space-y-1" aria-label="Prévu et réalisé">
        {rows.map((row) => (
          <li
            key={row.label}
            className="flex flex-wrap items-baseline justify-between gap-x-3"
          >
            <span className="min-w-[7rem] flex-1">{row.label}</span>
            <span className="ml-auto whitespace-nowrap tabular-nums">
              <span className="font-medium">
                {formatWholeEuros(row.actual)}
              </span>
              <span className="text-muted-foreground">
                {' '}
                / {formatWholeEuros(row.planned)} prévus
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Highlight({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      <p className="font-medium">{title}</p>
      <ul className="space-y-1" aria-label={title}>
        {children}
      </ul>
    </div>
  )
}

const TONE_CLASS = {
  bad: 'text-chart-delta-bad',
  good: 'text-chart-delta-good',
}

function CategoryLine({
  category,
  value,
  tone,
}: {
  category: ReportCategoryDto
  value: string
  tone: 'bad' | 'good'
}) {
  return (
    <li>
      <ItemRow
        density="compact"
        leading={<ReportCategoryIcon category={category} />}
        title={categoryName(category)}
        amount={<span className={TONE_CLASS[tone]}>{value}</span>}
      />
    </li>
  )
}

/** A category of the report, a question mark for the uncategorized. */
function ReportCategoryIcon({ category }: { category: ReportCategoryDto }) {
  return (
    <CategoryIcon
      icon={category.icon}
      color={category.color}
      fallback={category.categoryId === null ? CircleHelpIcon : undefined}
      size="sm"
    />
  )
}

/** Spending per category, as bars scaled on the largest. */
function SpendingBars({ expenses }: { expenses: ReportCategoryDto[] }) {
  const max = Math.max(...expenses.map((c) => c.amountCents))
  return (
    <div className="space-y-2">
      <p className="font-medium">Dépenses par catégorie</p>
      <ul className="space-y-2" aria-label="Dépenses par catégorie">
        {expenses.map((c) => (
          <li key={c.categoryId ?? 'none'} className="space-y-1">
            <div className="flex flex-wrap justify-between gap-x-3">
              <span className="flex min-w-[7rem] flex-1 items-center gap-2">
                <ReportCategoryIcon category={c} />
                <span className="min-w-0 break-words">{categoryName(c)}</span>
              </span>
              <span className="ml-auto whitespace-nowrap tabular-nums">
                {formatWholeEuros(c.amountCents)}
                {c.targetCents !== null && (
                  <span className="text-muted-foreground">
                    {' '}
                    / {formatWholeEuros(c.targetCents)}
                  </span>
                )}
              </span>
            </div>
            <Meter
              value={c.amountCents}
              max={max}
              color={c.color ?? 'var(--chart-other)'}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Figures that moved since the close: the report above keeps the old ones. */
export function Changes({ changes }: { changes: ReportChangeDto[] }) {
  const show = (cents: number | null) =>
    cents === null ? '—' : formatCents(cents)
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>Modifié depuis la clôture</AlertTitle>
      <AlertDescription>
        <ul className="w-full space-y-1">
          {changes.map((change) => (
            <li
              key={`${change.field}-${change.kind}-${change.categoryId}`}
              className="flex flex-wrap justify-between gap-x-3"
            >
              <span className="min-w-[7rem] flex-1">{changeLabel(change)}</span>
              <span className="ml-auto whitespace-nowrap tabular-nums">
                {show(change.closedCents)} → {show(change.currentCents)}
              </span>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  )
}
