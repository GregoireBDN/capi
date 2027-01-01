import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { monthBudget, monthBudgetBar } from '@capi/shared/month-answer'
import { FigureBar } from '#/amount/FigureBar'
import type { MonthReportDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/**
 * The budgeted categories' spending against their targets, the target level
 * with the title: Budget's own bar with its amounts in it (#1814), what was
 * spent then what is left.
 */
export function MonthBudget({ report }: { report: MonthReportDto }) {
  const theme = useTheme()
  const budget = monthBudget(report)
  if (!budget) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          <T size={19} color={theme.muted} tabular>
            {formatWholeEuros(budget.targetCents)}
          </T>
        }
      >
        Budget
      </SectionTitle>
      <FigureBar
        label="Budget dépensé"
        color={theme.primary}
        bar={monthBudgetBar(budget)}
      />
    </View>
  )
}
