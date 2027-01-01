import { View } from 'react-native'
import {
  formatCents,
  formatUnsignedZero,
  formatWholeEuros,
} from '@capi/shared/money'
import {
  categoryName,
  changeLabel,
  increaseText,
  incomeShortText,
  overBudgetText,
  planRows,
  reportHighlights,
  reportState,
  reportTotals,
} from '@capi/shared/month-review'
import { formatShortDay } from '@capi/shared/period'
import type {
  MonthCloseDto,
  MonthReportDto,
  ReportCategoryDto,
  ReportChangeDto,
} from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Meter } from '#/ui/Meter'
import { T, TIGHT_TEXT } from '#/ui/T'
import { CategoryDisc } from './CategoryDisc'
import { Block, Line, Words } from './Lines'

const percent = new Intl.NumberFormat('fr-FR', {
  style: 'percent',
  maximumFractionDigits: 1,
})

/**
 * The month's report: the frozen one once the month is closed (with what
 * moved since), else the live figures. Totals, the plan against the month,
 * the highlights (income short, biggest increases, over budget, one-offs),
 * then spending per category. Its CSV stays on the web.
 */
export function Report({ review }: { review: MonthCloseDto }) {
  const theme = useTheme()
  const report = review.closedReport ?? review.report
  const { expenses, increases, overBudget, incomeShort } =
    reportHighlights(report)
  const plan = planRows(report)
  return (
    <>
      <Words>{reportState(review.closedAt)}</Words>
      {review.changes.length > 0 && <Changes changes={review.changes} />}
      <Totals report={report} />
      {plan.length > 0 && (
        <Block title="Prévu et réalisé">
          {plan.map((row) => (
            <Line
              key={row.label}
              title={row.label}
              note={`${formatWholeEuros(row.planned)} prévus`}
              value={formatWholeEuros(row.actual)}
            />
          ))}
        </Block>
      )}
      <Highlight
        title="Revenus en dessous du prévu"
        categories={incomeShort}
        text={incomeShortText}
      />
      <Highlight
        title="Plus fortes hausses"
        categories={increases}
        text={increaseText}
      />
      <Highlight
        title="Au-dessus du budget"
        categories={overBudget}
        text={overBudgetText}
      />
      {report.oneOffs.length > 0 && (
        <Block title="Exceptionnels">
          {report.oneOffs.map((oneOff) => (
            <Line
              key={oneOff.transactionId}
              title={oneOff.label}
              note={formatShortDay(oneOff.date)}
              value={formatCents(oneOff.amountCents)}
            />
          ))}
        </Block>
      )}
      {expenses.length > 0 && <Spending expenses={expenses} />}
      {report.notes && (
        <Block title="Note">
          <T size={18} color={theme.foreground} style={{ padding: 16 }}>
            {report.notes}
          </T>
        </Block>
      )}
    </>
  )
}

/** The report's four totals, two by two. */
function Totals({ report }: { report: MonthReportDto }) {
  const theme = useTheme()
  return (
    <Card
      style={{
        padding: 18,
        rowGap: 16,
        flexDirection: 'row',
        flexWrap: 'wrap',
      }}
    >
      {reportTotals(report).map((item) => (
        <View key={item.label} accessible style={{ width: '50%', gap: 2 }}>
          <T size={15.5} color={theme.muted} numberOfLines={1}>
            {item.label}
          </T>
          <T
            size={21}
            weight={600}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {item.value}
          </T>
          {item.rate !== null && item.rate !== undefined && (
            <T size={15.5} color={theme.muted} tabular>
              {formatUnsignedZero(percent, item.rate)}
            </T>
          )}
        </View>
      ))}
    </Card>
  )
}

function Highlight({
  title,
  categories,
  text,
}: {
  title: string
  categories: readonly ReportCategoryDto[]
  text: (category: ReportCategoryDto) => string
}) {
  const theme = useTheme()
  if (categories.length === 0) return null
  return (
    <Block title={title}>
      {categories.map((category) => (
        <Line
          key={`${category.kind}-${category.categoryId}`}
          leading={<CategoryDisc category={category} size={32} />}
          title={categoryName(category)}
          value={text(category)}
          tone={theme.bad}
        />
      ))}
    </Block>
  )
}

/** Spending per category, as bars on the scale of the largest. */
function Spending({ expenses }: { expenses: readonly ReportCategoryDto[] }) {
  const theme = useTheme()
  const max = Math.max(...expenses.map((category) => category.amountCents))
  return (
    <Block title="Dépenses par catégorie">
      {expenses.map((category) => {
        const amount = formatWholeEuros(category.amountCents)
        const target =
          category.targetCents === null
            ? null
            : formatWholeEuros(category.targetCents)
        return (
          <View
            key={category.categoryId ?? 'none'}
            accessible
            accessibilityLabel={`${categoryName(category)}, ${amount}${target ? ` sur ${target}` : ''}`}
            style={{ gap: 7, paddingVertical: 9, paddingHorizontal: 16 }}
          >
            <View
              style={{ gap: 10, flexDirection: 'row', alignItems: 'center' }}
            >
              <CategoryDisc category={category} size={32} />
              <T size={18} weight={500} numberOfLines={2} style={{ flex: 1 }}>
                {categoryName(category)}
              </T>
              <T size={18} weight={600} tabular>
                {amount}
              </T>
              {target && (
                <T size={16} color={theme.muted} tabular>
                  {`/ ${target}`}
                </T>
              )}
            </View>
            <Meter
              value={category.amountCents}
              max={max}
              color={category.color ?? theme.chartOther}
            />
          </View>
        )
      })}
    </Block>
  )
}

const figure = (cents: number | null) =>
  cents === null ? '—' : formatCents(cents)

/** Figures that moved since the close: the report keeps the old ones. */
export function Changes({
  changes,
  bare = false,
}: {
  changes: readonly ReportChangeDto[]
  /** Under a title that says it already. */
  bare?: boolean
}) {
  const theme = useTheme()
  return (
    <Block
      title={bare ? undefined : 'Modifié depuis la clôture'}
      tone={theme.amber}
    >
      {changes.map((change) => (
        <Line
          key={`${change.field}-${change.kind}-${change.categoryId}`}
          title={changeLabel(change)}
          note={`${figure(change.closedCents)} à la clôture`}
          value={figure(change.currentCents)}
        />
      ))}
    </Block>
  )
}
