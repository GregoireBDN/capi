import { currentMonth } from '@capi/shared/calendar'
import { sharedBudgetsShown } from '@capi/shared/shared-budgets'
import { useQueries, useQuery } from '@tanstack/react-query'
import { Users } from 'lucide-react-native'
import { sharedBudgetsQuery, sharedMonthQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { LeftFigure, leftWords } from './LeftFigure'
import { FilledRow } from './FilledRow'
import { openPage } from './open'

/**
 * The budgets shared with a linked user (#562), a row each: what is left
 * for both; a tap opens its tab of Budget. This month's, or `month`'s on
 * the month's review.
 */
export function SharedBudgets({ month = currentMonth() }: { month?: string }) {
  const theme = useTheme()
  const tabs = sharedBudgetsShown(useQuery(sharedBudgetsQuery).data)
  const months = useQueries({
    queries: tabs.map((tab) => sharedMonthQuery(tab.id, month)),
  })
  return tabs.map((tab, index) => {
    const data = months[index].data
    if (!data || data.lines.length === 0) return null
    const { remainingCents, targetCents } = data.totals
    const over = remainingCents < 0
    const name = `Avec ${tab.partnerName}`
    return (
      <FilledRow
        key={tab.id}
        icon={Users}
        color={theme.chart7}
        name={name}
        label={`${name}, ${leftWords(remainingCents)}, voir le budget commun`}
        fill={{
          value: over ? 1 : remainingCents,
          max: over ? 1 : targetCents,
          color: over ? theme.over : undefined,
        }}
        mark={over ? undefined : 0.2}
        onPress={() => openPage(`/budget?avec=${tab.id}`)}
      >
        <LeftFigure remainingCents={remainingCents} />
      </FilledRow>
    )
  })
}
