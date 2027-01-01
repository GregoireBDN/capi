import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { monthColumns } from '@capi/shared/month-answer'
import {
  categoryLine,
  categoryName,
  spentCategories,
  TOP_CATEGORIES,
} from '@capi/shared/month-review'
import type {
  MonthPeriodDto,
  MonthReportDto,
  ReportCategoryDto,
} from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openCategory, openPage, openReport } from './open'
import { LINE_PAD, ReviewLine, useLineText } from './ReviewLine'

/** A character's width at most, in em. */
const CHARACTER = 0.58

/**
 * « Dépenses » (#1900): the largest expense categories in one white card,
 * two columns of figures, the month before and this one; no icon and no
 * colour. A line opens its operations of the month, the foot the whole
 * report and « Répartition ».
 */
export function Spending({
  report,
  period,
}: {
  report: MonthReportDto
  period: MonthPeriodDto
}) {
  const theme = useTheme()
  const { size, gap } = useLineText()
  const { month } = report
  const rows = spentCategories(report).slice(0, TOP_CATEGORIES)
  if (rows.length === 0) return <Keys month={month} />
  const heads = monthColumns(month, period)
  // The month's column is as wide as its longest amount: its head sits on it.
  const longest = Math.max(
    ...rows.map((row) => formatWholeEuros(row.amountCents).length),
  )
  const column = Math.max(longest, 4) * CHARACTER * size
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            // The title's own room is 5.
            style={{ gap, paddingRight: LINE_PAD - 5, flexDirection: 'row' }}
          >
            <T
              size={size}
              color={theme.muted}
              maxFontSizeMultiplier={TIGHT_TEXT}
            >
              {heads.before}
            </T>
            <T
              size={size}
              weight={600}
              maxFontSizeMultiplier={TIGHT_TEXT}
              style={{ minWidth: column, textAlign: 'right' }}
            >
              {heads.now}
            </T>
          </View>
        }
      >
        Dépenses
      </SectionTitle>
      <Card style={{ paddingTop: 6, paddingBottom: 14, gap: 6 }}>
        <View>
          {rows.map((category) => (
            <SpendingLine
              key={category.categoryId ?? 'none'}
              category={category}
              month={month}
              column={column}
            />
          ))}
        </View>
        <View style={{ paddingHorizontal: 14 }}>
          <Keys month={month} />
        </View>
      </Card>
    </View>
  )
}

function SpendingLine({
  category,
  month,
  column,
}: {
  category: ReportCategoryDto
  month: string
  column: number
}) {
  const theme = useTheme()
  const { size } = useLineText()
  const { over, deltaWords } = categoryLine(category)
  const name = categoryName(category)
  const amount = formatWholeEuros(category.amountCents)
  return (
    <ReviewLine
      name={name}
      label={[
        name,
        amount,
        deltaWords,
        over && 'au-dessus du budget',
        'voir les opérations',
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={() => openCategory(month, category.categoryId)}
    >
      <T
        size={size}
        tabular
        color={theme.muted}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {formatWholeEuros(category.previousAmountCents)}
      </T>
      <T
        size={size}
        weight={600}
        tabular
        maxFontSizeMultiplier={TIGHT_TEXT}
        style={{ minWidth: column, textAlign: 'right' }}
      >
        {amount}
      </T>
    </ReviewLine>
  )
}

/** To the whole of it: the month's report, and where its money went. */
function Keys({ month }: { month: string }) {
  return (
    <View style={{ gap: 10, flexDirection: 'row' }}>
      <Key label="Tout voir" onPress={() => openReport(month)} />
      <Key
        label="Répartition"
        onPress={() => openPage(`/money-flow?month=${month}`)}
      />
    </View>
  )
}

function Key({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme()
  const { size } = useLineText()
  return (
    <Press
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.band,
      }}
    >
      <T
        size={size - 1}
        weight={600}
        color={theme.primary}
        numberOfLines={1}
        maxFontSizeMultiplier={TIGHT_TEXT}
      >
        {label}
      </T>
    </Press>
  )
}
