import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  CircleHelp,
} from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import {
  categoryLine,
  categoryName,
  spentCategories,
  TOP_CATEGORIES,
} from '@capi/shared/month-review'
import type { MonthReportDto, ReportCategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { mix, useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openCategory, openReport } from './open'

/** A report's category as a disc, a question mark for the uncategorized. */
export function CategoryDisc({
  category,
  size,
}: {
  category: ReportCategoryDto
  size?: number
}) {
  return (
    <Disc
      icon={category.categoryId ? categoryIcon(category.icon) : CircleHelp}
      color={category.color}
      size={size}
    />
  )
}

/**
 * The largest expense categories, each against the month before (and red
 * over its target): a card each, which opens its operations of the month.
 * The title leads to the whole report.
 */
export function Categories({
  report,
  month,
}: {
  report: MonthReportDto
  month: string
}) {
  const expenses = spentCategories(report)
  if (expenses.length === 0) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle onOpen={() => openReport(month)}>Catégories</SectionTitle>
      {expenses.slice(0, TOP_CATEGORIES).map((category) => (
        <CategoryCard
          key={category.categoryId ?? 'none'}
          category={category}
          month={month}
        />
      ))}
    </View>
  )
}

function CategoryCard({
  category,
  month,
}: {
  category: ReportCategoryDto
  month: string
}) {
  const theme = useTheme()
  const { over, deltaCents, good, deltaWords } = categoryLine(category)
  const name = categoryName(category)
  const amount = formatWholeEuros(category.amountCents)
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={[name, amount, deltaWords, 'voir les opérations']
          .filter(Boolean)
          .join(', ')}
        onPress={() => openCategory(month, category.categoryId)}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <CategoryDisc category={category} />
        <View style={{ flex: 1, gap: 3, alignItems: 'flex-start' }}>
          <T weight={500} numberOfLines={1}>
            {name}
          </T>
          <Delta cents={deltaCents} good={good} />
        </View>
        <T
          weight={600}
          tabular
          color={over ? theme.bad : undefined}
          maxFontSizeMultiplier={TIGHT_TEXT}
        >
          {amount}
        </T>
        {/* It opens its operations: the › of every row that opens (#1550). */}
        <ChevronRight size={20} color={theme.muted} />
      </Press>
    </Card>
  )
}

/** An amount up or down against the month before, green when it is good. */
function Delta({ cents, good }: { cents: number; good: boolean }) {
  const theme = useTheme()
  if (cents === 0) return null
  const Arrow = cents < 0 ? ArrowDown : ArrowUp
  const tone = good ? theme.good : theme.bad
  return (
    <View
      style={{
        gap: 2,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 99,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: mix(tone, theme.card, 0.12),
      }}
    >
      <Arrow size={13} color={tone} strokeWidth={2.6} />
      <T size={14.5} weight={600} color={tone} tabular>
        {formatWholeEuros(Math.abs(cents))}
      </T>
    </View>
  )
}
