import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { FLOW_TITLE } from '@capi/shared/money-flow'
import {
  categoryLine,
  categoryName,
  spentCategories,
  TOP_CATEGORIES,
} from '@capi/shared/month-review'
import type { MonthReportDto, ReportCategoryDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { PalePill } from '#/ui/PalePill'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openCategory, openPage, openReport } from './open'
import { ReviewLine, useLineText } from './ReviewLine'

/**
 * « Dépenses » (#1900): the month's largest expense categories in one white
 * card, a name and an amount, no icon and no colour (the owner, 2027-01-01,
 * of a column for the month before: « je pense qu'il n'y a pas besoin »). A
 * line opens its operations of the month, « Voir › » the whole report, the
 * foot where the month's money went.
 */
export function Spending({ report }: { report: MonthReportDto }) {
  const { month } = report
  const rows = spentCategories(report).slice(0, TOP_CATEGORIES)
  return (
    <View style={{ gap: 9 }}>
      <SectionTitle
        end={
          <PalePill
            more
            word="Voir"
            label="Voir toutes les dépenses"
            onPress={() => openReport(month)}
          />
        }
      >
        Dépenses
      </SectionTitle>
      {rows.length === 0 ? (
        <FlowKey month={month} />
      ) : (
        <Card style={{ paddingTop: 6, paddingBottom: 14, gap: 6 }}>
          <View>
            {rows.map((category) => (
              <SpendingLine
                key={category.categoryId ?? 'none'}
                category={category}
                month={month}
              />
            ))}
          </View>
          <View style={{ paddingHorizontal: 14 }}>
            <FlowKey month={month} />
          </View>
        </Card>
      )}
    </View>
  )
}

function SpendingLine({
  category,
  month,
}: {
  category: ReportCategoryDto
  month: string
}) {
  const { size } = useLineText()
  const { over } = categoryLine(category)
  const name = categoryName(category)
  const amount = formatWholeEuros(category.amountCents)
  return (
    <ReviewLine
      name={name}
      label={[
        name,
        amount,
        over && 'au-dessus du budget',
        'voir les opérations',
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={() => openCategory(month, category.categoryId)}
    >
      <T size={size} weight={600} tabular maxFontSizeMultiplier={TIGHT_TEXT}>
        {amount}
      </T>
    </ReviewLine>
  )
}

/** « Où va l’argent »: the month's money, from where to where. */
function FlowKey({ month }: { month: string }) {
  const theme = useTheme()
  const { size } = useLineText()
  return (
    <Press
      accessibilityLabel={FLOW_TITLE}
      onPress={() => openPage(`/money-flow?month=${month}`)}
      style={{
        minHeight: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.band,
      }}
    >
      <T size={size - 1} weight={600} color={theme.primary}>
        {FLOW_TITLE}
      </T>
    </Press>
  )
}
