import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { monthBudget } from '@capi/shared/month-review'
import type { MonthReportDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Meter } from '#/ui/Meter'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/** The budgeted categories' spending against their targets, as one bar. */
export function MonthBudget({ report }: { report: MonthReportDto }) {
  const theme = useTheme()
  const budget = monthBudget(report)
  if (!budget) return null
  const spent = formatWholeEuros(budget.spentCents)
  const target = formatWholeEuros(budget.targetCents)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={
          <View
            accessible
            accessibilityLabel={`${spent} sur ${target}`}
            style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}
          >
            <T size={17} weight={600} tabular>
              {spent}
            </T>
            <T size={17} color={theme.muted} tabular>
              {`/ ${target}`}
            </T>
          </View>
        }
      >
        Budget
      </SectionTitle>
      <Card style={{ padding: 18 }}>
        <Meter
          label="Budget dépensé"
          valueText={`${spent} sur ${target}`}
          value={budget.spentCents}
          max={Math.max(budget.targetCents, 1)}
          height={12}
          color={budget.over ? theme.bad : undefined}
        />
      </Card>
    </View>
  )
}
